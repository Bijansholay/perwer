import React, { useState } from 'react';
import { ShieldCheck, UserCheck, UserX, AlertCircle, Check, X, RefreshCw, Users, Clock, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'approved' | 'rejected' | 'users'
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // Mock data matching the spec for sign-up requests & users
  const [requests, setRequests] = useState([
    { id: '1', email: 'adebayo.t@company.com', status: 'pending', created_at: '2026-11-12T10:30:00Z' },
    { id: '2', email: 'chioma.n@company.com', status: 'pending', created_at: '2026-11-12T14:15:00Z' },
    { id: '3', email: 'ibrahim.m@company.com', status: 'approved', created_at: '2026-11-11T09:00:00Z' },
    { id: '4', email: 'sarah.k@company.com', status: 'rejected', created_at: '2026-11-10T16:20:00Z', rejected_reason: 'External domain not authorized' },
  ]);

  const [users, setUsers] = useState([
    { id: 'u1', email: 'bashir@3reeinnovations.com', role: 'admin', status: 'active', token_version: 0 },
    { id: 'u2', email: 'ibrahim.m@company.com', role: 'user', status: 'active', token_version: 0 },
  ]);

  const handleApprove = (id) => {
    setRequests(requests.map(r => r.id === id ? { ...r, status: 'approved' } : r));
    toast.success('Sign-up request approved and setup email queued[cite: 6].');
  };

  const handleOpenReject = (req) => {
    setSelectedRequest(req);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = () => {
    if (!selectedRequest) return;
    setRequests(requests.map(r => r.id === selectedRequest.id ? { ...r, status: 'rejected', rejected_reason: rejectReason || 'Not verified by admin' } : r));
    setRejectModalOpen(false);
    setSelectedRequest(null);
    toast.success('Request rejected and notification email sent[cite: 6].');
  };

  const handleUserAction = (userId, action) => {
    setUsers(users.map(u => {
      if (u.id === userId) {
        if (action === 'disable') return { ...u, status: 'disabled', token_version: u.token_version + 1 };
        if (action === 'enable') return { ...u, status: 'active' };
        if (action === 'force-logout') return { ...u, token_version: u.token_version + 1 };
      }
      return u;
    }));
    toast.success(`User action '${action}' executed successfully (token version bumped)[cite: 6].`);
  };

  const filteredRequests = requests.filter(r => {
    if (activeTab === 'pending') return r.status === 'pending';
    if (activeTab === 'approved') return r.status === 'approved';
    if (activeTab === 'rejected') return r.status === 'rejected';
    return false;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto pb-12">
      
      {/* Header */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="text-xs uppercase tracking-wider font-semibold bg-[#5E7C0A]/10 text-[#5E7C0A] px-2.5 py-1 rounded-full">
              Admin Control Panel
            </span>
            <span className="text-xs uppercase tracking-wider font-semibold bg-red-100 text-red-800 px-2.5 py-1 rounded-full">
              Role: Admin Only[cite: 6]
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black text-[#111111] tracking-tight">
            Sign-up Requests & User Management
          </h1>
          <p className="text-sm text-gray-500 font-body">
            Review pending onboarding requests and manage user session states[cite: 6].
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-200 overflow-x-auto pb-2">
        {[
          { id: 'pending', label: 'Pending Requests', icon: Clock, count: requests.filter(r => r.status === 'pending').length },
          { id: 'approved', label: 'Approved', icon: Check, count: requests.filter(r => r.status === 'approved').length },
          { id: 'rejected', label: 'Rejected', icon: X, count: requests.filter(r => r.status === 'rejected').length },
          { id: 'users', label: 'Registered Users', icon: Users, count: users.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-semibold transition-all flex-shrink-0 ${
                isActive 
                  ? 'bg-[#111111] text-white shadow-md' 
                  : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[#E5CF00]' : 'text-gray-400'}`} />
              <span>{tab.label}</span>
              <span className={`ml-1.5 px-2 py-0.5 rounded-full text-[10px] ${isActive ? 'bg-[#E5CF00] text-black font-bold' : 'bg-gray-100 text-gray-600'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content Section */}
      {activeTab !== 'users' ? (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-lg font-heading font-bold text-[#111111] capitalize">
              {activeTab} Sign-up Requests
            </h3>
            <span className="text-xs text-gray-400 font-medium">Showing {filteredRequests.length} entries[cite: 6]</span>
          </div>

          {filteredRequests.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                    <th className="p-4">Email Address</th>
                    <th className="p-4">Submission Date</th>
                    <th className="p-4">Status</th>
                    {activeTab === 'rejected' && <th className="p-4">Rejection Reason</th>}
                    <th className="p-4 text-right">Actions[cite: 6]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-body">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4 font-semibold text-[#111111]">{req.email}</td>
                      <td className="p-4 text-gray-500">{new Date(req.created_at).toLocaleString()}</td>
                      <td className="p-4">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                          req.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                          req.status === 'approved' ? 'bg-[#5E7C0A]/10 text-[#5E7C0A]' : 'bg-red-100 text-red-800'
                        }`}>
                          {req.status}
                        </span>
                      </td>
                      {activeTab === 'rejected' && (
                        <td className="p-4 text-gray-600 italic">{req.rejected_reason || '—'}</td>
                      )}
                      <td className="p-4 text-right space-x-2">
                        {req.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(req.id)}
                              className="px-3 py-1.5 bg-[#5E7C0A] hover:bg-[#5E7C0A]/90 text-white font-semibold rounded-xl text-xs transition-colors shadow-sm"
                            >
                              Approve[cite: 6]
                            </button>
                            <button
                              onClick={() => handleOpenReject(req)}
                              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-semibold rounded-xl text-xs transition-colors"
                            >
                              Reject[cite: 6]
                            </button>
                          </>
                        )}
                        {req.status !== 'pending' && (
                          <span className="text-gray-400 text-xs italic">Processed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-12 text-center text-gray-400 space-y-2">
              <AlertCircle className="w-8 h-8 mx-auto text-gray-300" />
              <p className="text-sm font-medium">No {activeTab} sign-up requests found.</p>
            </div>
          )}
        </div>
      ) : (
        /* Users Management Table */
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-lg font-heading font-bold text-[#111111]">
              Registered System Users
            </h3>
            <span className="text-xs text-gray-400 font-medium">Total: {users.length} users[cite: 6]</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                  <th className="p-4">User Email</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Account Status</th>
                  <th className="p-4">Token Version (Revocation Ver)[cite: 6]</th>
                  <th className="p-4 text-right">Admin Controls[cite: 6]</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-body">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-4 font-semibold text-[#111111]">{u.email}</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${u.role === 'admin' ? 'bg-[#E5CF00]/30 text-[#111111]' : 'bg-gray-100 text-gray-700'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${u.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="p-4 font-mono text-gray-600">v{u.token_version}</td>
                    <td className="p-4 text-right space-x-2">
                      {u.status === 'active' ? (
                        <button
                          onClick={() => handleUserAction(u.id, 'disable')}
                          className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-semibold rounded-xl text-xs transition-colors"
                        >
                          Disable[cite: 6]
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUserAction(u.id, 'enable')}
                          className="px-3 py-1.5 bg-green-50 hover:bg-green-100 text-green-700 font-semibold rounded-xl text-xs transition-colors"
                        >
                          Enable[cite: 6]
                        </button>
                      )}
                      <button
                        onClick={() => handleUserAction(u.id, 'force-logout')}
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl text-xs transition-colors"
                      >
                        Force Logout[cite: 6]
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-heading font-bold text-[#111111]">Reject Sign-up Request</h3>
            <p className="text-xs text-gray-500">
              Provide an optional reason for rejecting <strong className="text-[#111111]">{selectedRequest?.email}</strong>. This will be included in the notification email[cite: 6].
            </p>
            <textarea
              rows="3"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Domain not recognized or security verification failed..."
              className="w-full p-3 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
            />
            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs transition-colors shadow-sm"
              >
                Confirm Rejection[cite: 6]
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}