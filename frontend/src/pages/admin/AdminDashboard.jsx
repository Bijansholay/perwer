import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Clock, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  adminUserAction,
  approveSignupRequest,
  createAdminAccount,
  listAdminUsers,
  listSignupRequests,
  rejectSignupRequest,
} from '../../api/client.js';

const requestTabs = [
  { id: 'pending', label: 'Pending Requests', icon: Clock },
  { id: 'approved', label: 'Approved', icon: Check },
  { id: 'rejected', label: 'Rejected', icon: X },
];

export default function AdminDashboard({ onError, userRole }) {
  const isSuperAdmin = userRole === 'super_admin';
  const [activeTab, setActiveTab] = useState('pending');
  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [retryAfter, setRetryAfter] = useState(0);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  useEffect(() => {
    if (retryAfter <= 0) return undefined;
    const timer = window.setTimeout(() => setRetryAfter((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter]);

  function handleRequestError(error) {
    if (error.status === 429) setRetryAfter(Math.max(1, error.retryAfter || 60));
    onError(error.message);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    const request = activeTab === 'users'
      ? listAdminUsers()
      : listSignupRequests(activeTab);
    request.then((result) => {
      if (!active) return;
      if (activeTab === 'users') setUsers(result.users || []);
      else setRequests(result.requests || []);
    }).catch(handleRequestError).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [activeTab, reloadKey, onError]);

  async function handleApprove(id) {
    try {
      await approveSignupRequest(id);
      toast.success('Request approved. A password setup email was queued.');
      setReloadKey((value) => value + 1);
    } catch (error) { handleRequestError(error); }
  }

  async function handleConfirmReject() {
    if (!selectedRequest) return;
    try {
      await rejectSignupRequest(selectedRequest.id, rejectReason);
      toast.success('Request rejected.');
      setRejectModalOpen(false);
      setSelectedRequest(null);
      setReloadKey((value) => value + 1);
    } catch (error) { handleRequestError(error); }
  }

  async function handleUserAction(id, action) {
    try {
      await adminUserAction(id, action);
      toast.success(`User action completed: ${action.replaceAll('-', ' ')}.`);
      setReloadKey((value) => value + 1);
    } catch (error) { handleRequestError(error); }
  }

  async function handleCreateAdmin(event) {
    event.preventDefault();
    setCreatingAdmin(true);
    try {
      await createAdminAccount(newAdminEmail);
      setNewAdminEmail('');
      toast.success('Administrator created. A password setup email was queued.');
      setReloadKey((value) => value + 1);
    } catch (error) {
      handleRequestError(error);
    } finally {
      setCreatingAdmin(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 pb-12">
      <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
        <span className="rounded-full bg-[#5E7C0A]/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#5E7C0A]">Admin Control Panel</span>
        <h1 className="mt-3 text-2xl font-black tracking-tight text-[#111111] sm:text-3xl">Sign-up Requests &amp; User Management</h1>
        <p className="mt-2 text-sm text-gray-500">Review access requests and manage account sessions.</p>
        {isSuperAdmin && <form onSubmit={handleCreateAdmin} className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-5 sm:flex-row">
          <label className="flex-1 text-xs font-semibold text-gray-600">Create administrator<input type="email" required autoComplete="email" value={newAdminEmail} onChange={(event) => setNewAdminEmail(event.target.value)} placeholder="admin@company.com" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal" /></label>
          <button type="submit" disabled={creatingAdmin || retryAfter > 0} className="self-end rounded-xl bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{creatingAdmin ? 'Creating…' : 'Create admin'}</button>
          <p className="self-center text-xs text-gray-500">They receive a one-time password setup link.</p>
        </form>}
      </section>

      {retryAfter > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800" role="status">Too many admin requests. Actions are paused for {retryAfter}s.</p>}

      <div className="flex items-center gap-2 overflow-x-auto border-b border-gray-200 pb-2">
        {[...requestTabs, { id: 'users', label: 'Registered Users', icon: Users }].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex flex-shrink-0 items-center gap-2 rounded-2xl px-5 py-3 text-xs font-semibold transition-all sm:text-sm ${active ? 'bg-[#111111] text-white shadow-md' : 'border border-gray-100 bg-white text-gray-600 hover:bg-gray-50'}`}>
            <Icon className={`h-4 w-4 ${active ? 'text-[#E5CF00]' : 'text-gray-400'}`} /><span>{tab.label}</span>
          </button>;
        })}
      </div>

      <section className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 p-6">
          <h2 className="text-lg font-bold text-[#111111]">{activeTab === 'users' ? 'Registered System Users' : `${activeTab[0].toUpperCase()}${activeTab.slice(1)} Sign-up Requests`}</h2>
          <span className="text-xs text-gray-400">{loading ? 'Loading…' : `${activeTab === 'users' ? users.length : requests.length} entries`}</span>
        </div>
        {loading ? <p className="p-10 text-center text-sm text-gray-500">Loading account data…</p> : activeTab === 'users' ? (
          users.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b bg-gray-50 text-xs uppercase text-gray-500"><th className="p-4">User Email</th><th className="p-4">Role</th><th className="p-4">Status</th><th className="p-4">Token Version</th><th className="p-4 text-right">Actions</th></tr></thead><tbody className="divide-y">
            {users.map((user) => <tr key={user.id}><td className="p-4 font-semibold">{user.email}</td><td className="p-4 capitalize">{user.role}</td><td className="p-4 capitalize">{user.status}</td><td className="p-4">v{user.token_version}</td><td className="space-x-2 p-4 text-right">
              {user.role !== 'super_admin' && (user.role !== 'admin' || isSuperAdmin) && <>{user.status === 'active' ? <button disabled={retryAfter > 0} onClick={() => handleUserAction(user.id, 'disable')} className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-50">Disable</button> : user.status === 'disabled' ? <button disabled={retryAfter > 0} onClick={() => handleUserAction(user.id, 'enable')} className="rounded-xl bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 disabled:opacity-50">Enable</button> : null}
              <button disabled={retryAfter > 0} onClick={() => handleUserAction(user.id, 'force-logout')} className="rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 disabled:opacity-50">Force Logout</button></>}
            </td></tr>)}
          </tbody></table></div> : <EmptyState label="users" />
        ) : requests.length ? (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b bg-gray-50 text-xs uppercase text-gray-500"><th className="p-4">Email Address</th><th className="p-4">Submission Date</th><th className="p-4">Status</th>{activeTab === 'rejected' && <th className="p-4">Reason</th>}<th className="p-4 text-right">Actions</th></tr></thead><tbody className="divide-y">
            {requests.map((item) => <tr key={item.id}><td className="p-4 font-semibold">{item.email}</td><td className="p-4">{new Date(item.created_at).toLocaleString()}</td><td className="p-4 capitalize">{item.status}</td>{activeTab === 'rejected' && <td className="p-4">{item.rejected_reason || '—'}</td>}<td className="space-x-2 p-4 text-right">
              {item.status === 'pending' ? <><button disabled={retryAfter > 0} onClick={() => handleApprove(item.id)} className="rounded-xl bg-[#5E7C0A] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Approve</button><button disabled={retryAfter > 0} onClick={() => { setSelectedRequest(item); setRejectReason(''); setRejectModalOpen(true); }} className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-50">Reject</button></> : <span className="text-xs text-gray-400">Processed</span>}
            </td></tr>)}
          </tbody></table></div>
        ) : <EmptyState label={activeTab} />}
      </section>

      {rejectModalOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"><div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
        <h2 className="text-lg font-bold">Reject Sign-up Request</h2><p className="text-sm text-gray-500">Optional reason for {selectedRequest?.email}.</p>
        <textarea rows="3" value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} maxLength={500} className="w-full rounded-2xl border border-gray-200 p-3 text-sm" />
        <div className="flex justify-end gap-3"><button onClick={() => setRejectModalOpen(false)} className="rounded-xl bg-gray-100 px-4 py-2 text-sm">Cancel</button><button disabled={retryAfter > 0} onClick={handleConfirmReject} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm rejection</button></div>
      </div></div>}
    </div>
  );
}

function EmptyState({ label }) {
  return <div className="space-y-2 p-12 text-center text-gray-400"><AlertCircle className="mx-auto h-8 w-8 text-gray-300" /><p className="text-sm">No {label} found.</p></div>;
}
