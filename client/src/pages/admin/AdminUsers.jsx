import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { useAuth } from '../../contexts/AuthContext'
import {
  fetchAdminUserDetail,
  fetchAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../../services/admin'
import { getErrorMessage } from '../../services/errors'

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString()
}

export default function AdminUsers() {
  const { user: currentAdmin } = useAuth()
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({ search: '', role: '', status: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const [selectedUser, setSelectedUser] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionReason, setActionReason] = useState('')
  const [busyId, setBusyId] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminUsers({
        page,
        limit: 15,
        search: filters.search,
        role: filters.role,
        status: filters.status,
      })
      setUsers(result.users || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, filters])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const openDetail = async (userRow) => {
    setSelectedUser(userRow)
    setActionReason('')
    setDetailLoading(true)
    try {
      const full = await fetchAdminUserDetail(userRow.id)
      setSelectedUser(full)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleStatusToggle = async (targetUser, nextStatus) => {
    setBusyId(targetUser.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateAdminUserStatus(targetUser.id, {
        status: nextStatus,
        reason: actionReason.trim() || null,
      })
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      )
      setSelectedUser((current) =>
        current?.id === updated.id ? { ...current, ...updated } : current,
      )
      setActionReason('')
      setNotice(
        nextStatus === 'suspended'
          ? `Suspended ${updated.fullName}.`
          : `Restored ${updated.fullName}.`,
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleRoleChange = async (targetUser, nextRole) => {
    setBusyId(targetUser.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateAdminUserRole(targetUser.id, {
        role: nextRole,
        reason: actionReason.trim() || null,
      })
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      )
      setSelectedUser((current) =>
        current?.id === updated.id ? { ...current, ...updated } : current,
      )
      setActionReason('')
      setNotice(`Updated ${updated.fullName} role to ${updated.role}.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleSearchSubmit = (event) => {
    event.preventDefault()
    setPage(1)
    setFilters((current) => ({ ...current, search: searchInput.trim() }))
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
          User management
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
          Registered Users
        </h1>
        <p className="mt-1 text-sm text-[#4A5550]">
          Search accounts, inspect activity, manage roles, and suspend or restore access.
        </p>
      </header>

      <form
        onSubmit={handleSearchSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm sm:grid-cols-[1.5fr_0.7fr_0.7fr_auto] sm:items-end"
      >
        <label className="text-xs font-semibold text-[#14362B]">
          Search users
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Name, email, or @username"
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-xs font-semibold text-[#14362B]">
          Role
          <select
            aria-label="Filter by role"
            value={filters.role}
            onChange={(event) => {
              setPage(1)
              setFilters((current) => ({ ...current, role: event.target.value }))
            }}
            className={`${inputClass} mt-1`}
          >
            <option value="" className="bg-white text-[#14362B]">All roles</option>
            <option value="user" className="bg-white text-[#14362B]">User</option>
            <option value="admin" className="bg-white text-[#14362B]">Admin</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-[#14362B]">
          Status
          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => {
              setPage(1)
              setFilters((current) => ({ ...current, status: event.target.value }))
            }}
            className={`${inputClass} mt-1`}
          >
            <option value="" className="bg-white text-[#14362B]">All statuses</option>
            <option value="active" className="bg-white text-[#14362B]">Active</option>
            <option value="suspended" className="bg-white text-[#14362B]">Suspended</option>
          </select>
        </label>
        <Button
          type="submit"
          size="md"
          variant="accent"
          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
        >
          Search
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]">
          {notice}
        </div>
      )}

      <div className="overflow-x-auto rounded-3xl border border-[#E8E4DA] bg-white shadow-sm">
        {loading ? (
          <div className="space-y-2 p-5" aria-label="Loading users">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-xl bg-[#FAF8F3]" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#4A5550]">
            No user accounts match the current filters.
          </p>
        ) : (
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E8E4DA] bg-[#FAF8F3] text-xs uppercase tracking-wider text-[#4A5550]">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Email status</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Joined</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E4DA]">
              {users.map((row) => {
                const isSelf = currentAdmin?.id === row.id
                return (
                  <tr key={row.id} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#14362B]">
                        {row.fullName}
                        {isSelf && (
                          <span className="ml-2 rounded-full bg-[#E1EFE6] px-2 py-0.5 text-[10px] font-bold text-[#14362B]">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#4A5550]">
                        {row.email}
                        {row.username ? ` · @${row.username}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold ${
                          row.emailVerified
                            ? 'bg-[#E1EFE6] text-[#14362B]'
                            : 'bg-[#FDF3DC] text-[#8A5A00]'
                        }`}
                      >
                        {row.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize text-[#14362B]">
                      {row.role}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          row.status === 'suspended'
                            ? 'bg-[#FDECE8] text-[#B83B1D]'
                            : 'bg-[#E1EFE6] text-[#14362B]'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A5550]">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        onClick={() => openDetail(row)}
                      >
                        Manage
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            disabled={!pagination.hasPreviousPage}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-[#4A5550]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* User Detail & Management Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedUser(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-user-modal-title"
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E8E4DA] pb-4">
              <div>
                <h2 id="admin-user-modal-title" className="font-heading text-lg font-bold text-[#14362B]">
                  {selectedUser.fullName}
                </h2>
                <p className="text-xs text-[#4A5550]">
                  {selectedUser.email}
                  {selectedUser.username ? ` · @${selectedUser.username}` : ''}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => setSelectedUser(null)}
              >
                Close
              </Button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                  <p className="text-[#4A5550]">Role</p>
                  <p className="mt-1 font-bold capitalize text-[#14362B]">{selectedUser.role}</p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                  <p className="text-[#4A5550]">Status</p>
                  <p className="mt-1 font-bold capitalize text-[#14362B]">{selectedUser.status}</p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                  <p className="text-[#4A5550]">Email</p>
                  <p className="mt-1 font-bold text-[#14362B]">
                    {selectedUser.emailVerified ? 'Verified' : 'Unverified'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                  <p className="text-[#4A5550]">Joined</p>
                  <p className="mt-1 font-bold text-[#14362B]">{formatDate(selectedUser.createdAt)}</p>
                </div>
              </div>

              {detailLoading ? (
                <div className="h-14 animate-pulse rounded-2xl bg-[#FAF8F3]" />
              ) : selectedUser.activity ? (
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3 text-xs text-[#4A5550] sm:grid-cols-4">
                  <span>Posts: <strong className="text-[#14362B]">{selectedUser.activity.postsCount}</strong></span>
                  <span>Comments: <strong className="text-[#14362B]">{selectedUser.activity.commentsCount}</strong></span>
                  <span>Trips: <strong className="text-[#14362B]">{selectedUser.activity.tripsCount}</strong></span>
                  <span>Reports: <strong className="text-[#14362B]">{selectedUser.activity.reportsAgainstCount}</strong></span>
                </div>
              ) : null}

              <label className="block text-xs font-semibold text-[#14362B]">
                Audit reason (optional)
                <input
                  type="text"
                  maxLength="500"
                  value={actionReason}
                  onChange={(event) => setActionReason(event.target.value)}
                  placeholder="Document reason for suspension, restoration, or role change"
                  className={`${inputClass} mt-1`}
                />
              </label>

              {currentAdmin?.id === selectedUser.id ? (
                <p className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3 text-xs text-[#4A5550]">
                  You are viewing your own administrator account. Self-suspension and self-demotion are blocked for safety.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 pt-2">
                  {selectedUser.status === 'active' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#F26744]/30 bg-[#FDECE8] text-[#B83B1D] hover:bg-[#B83B1D] hover:text-white"
                      disabled={busyId === selectedUser.id}
                      onClick={() => handleStatusToggle(selectedUser, 'suspended')}
                    >
                      Suspend account
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="accent"
                      className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                      disabled={busyId === selectedUser.id}
                      onClick={() => handleStatusToggle(selectedUser, 'active')}
                    >
                      Restore account
                    </Button>
                  )}

                  {selectedUser.role === 'user' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      disabled={busyId === selectedUser.id}
                      onClick={() => handleRoleChange(selectedUser, 'admin')}
                    >
                      Promote to Admin
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      disabled={busyId === selectedUser.id}
                      onClick={() => handleRoleChange(selectedUser, 'user')}
                    >
                      Demote to User
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
