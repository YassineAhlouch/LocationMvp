import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import dayjs from 'dayjs'
import Avatar from '@/components/ui/Avatar'
import Badge from '@/components/ui/Badge'
import Tag from '@/components/ui/Tag'
import Button from '@/components/ui/Button'
import Select from '@/components/ui/Select'
import ActionBar from '@/components/ui/ActionBar'
import DebouceInput from '@/components/shared/DebouceInput'
import DataTable from '@/components/shared/DataTable'
import Container from '@/components/shared/Container'
import OverflowTabs from '@/components/shared/OverflowTabs'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { LuSearch } from 'react-icons/lu'
import type { ColumnDef, Row } from '@/components/shared/DataTable'
import {
    apiGetUsers,
    apiGetRoles,
    apiUpdateUser,
} from '@/services/LocationService'
import type { Role, StaffUser } from '@/@types/location'
import UserEditDrawer from './UserEditDrawer'
import RolesTab from './RolesTab'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import { LiEdit, LiTrash, LiUser, LiShieldCircle } from '@/icons'
import useRandomColor from '@/utils/hooks/useRandomColor'
import classNames from '@/utils/classNames'
import acronym from '@/utils/acronym'
import useTranslation from '@/utils/hooks/useTranslation'
import usePermissions from '@/utils/hooks/usePermissions'
import type { Translator } from './shared'

const tabList = (t: Translator) => [
    {
        value: 'users',
        label: (
            <span className="flex items-center gap-2">
                <LiUser className="text-lg" />
                <span>{t('users.tabs.users', 'Users')}</span>
            </span>
        ),
    },
    {
        value: 'roles',
        label: (
            <span className="flex items-center gap-2">
                <LiShieldCircle className="text-lg" />
                <span>{t('users.tabs.roles', 'Role & Permissions')}</span>
            </span>
        ),
    },
]

const UserName = ({ row }: { row: StaffUser }) => {
    const generateRandomColor = useRandomColor()

    return (
        <div className="flex items-center gap-2 py-0.25">
            <Avatar
                size={20}
                shape="circle"
                className={classNames(
                    'border-0 text-gray-900',
                    generateRandomColor(row.full_name).background,
                )}
            >
                {acronym(row.full_name)}
            </Avatar>
            <span className="heading-text text-nowrap font-medium">
                {row.full_name}
            </span>
        </div>
    )
}

const UserStatus = ({ active }: { active: boolean }) => {
    const { t } = useTranslation()

    return (
        <div className="flex items-center">
            <div className="flex items-center gap-1 font-medium">
                <Badge
                    className={classNames(
                        'h-2 w-2 rounded-full',
                        active ? 'bg-success' : 'bg-warning',
                    )}
                />
                <span className="heading-text capitalize">
                    {active
                        ? t('users.status.active', 'Active')
                        : t('users.status.inactive', 'Inactive')}
                </span>
            </div>
        </div>
    )
}

const ListeUtilisateurs = () => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const navigate = useNavigate()

    const [currentTab, setCurrentTab] = useState('users')

    const [users, setUsers] = useState<StaffUser[]>([])
    const [roles, setRoles] = useState<{ value: number; label: string }[]>([])
    const [loading, setLoading] = useState(true)
    const [total, setTotal] = useState(0)
    const [pageIndex, setPageIndex] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [q, setQ] = useState('')
    const [roleFilter, setRoleFilter] = useState('')
    const [selectedRows, setSelectedRows] = useState<StaffUser[]>([])

    const tabs = useMemo(
        () =>
            can('roles.view')
                ? tabList(t)
                : tabList(t).filter((tab) => tab.value !== 'roles'),
        [can, t],
    )
    const roleOptions = useMemo(
        () => [
            { value: '', label: t('users.allRoles', 'All roles') },
            ...roles,
        ],
        [roles, t],
    )

    const [editDrawerOpen, setEditDrawerOpen] = useState(false)
    const [editing, setEditing] = useState<StaffUser | null>(null)
    const [deactivating, setDeactivating] = useState<StaffUser | null>(null)
    const [bulkDeactivateOpen, setBulkDeactivateOpen] = useState(false)

    useEffect(() => {
        apiGetRoles({ per_page: 100 })
            .then((res) =>
                setRoles(
                    res.data.map((role: Role) => ({
                        value: role.id,
                        label: role.name,
                    })),
                ),
            )
            .catch(() => setRoles([]))
    }, [])

    const fetchUsers = useCallback(() => {
        setLoading(true)
        const params: Record<string, unknown> = {
            page: pageIndex,
            per_page: pageSize,
        }
        if (q.trim()) {
            params.q = q.trim()
        }
        if (roleFilter) {
            params.role_id = roleFilter
        }
        apiGetUsers(params)
            .then((res) => {
                setUsers(res.data)
                setTotal(res.meta.total)
            })
            .catch(() => {
                setUsers([])
                setTotal(0)
            })
            .finally(() => setLoading(false))
    }, [pageIndex, pageSize, q, roleFilter])

    useEffect(() => {
        fetchUsers()
    }, [fetchUsers])

    const handlePageChange = (page: number) => {
        setSelectedRows([])
        setPageIndex(page)
    }

    const handlePageSizeChange = (size: number) => {
        setSelectedRows([])
        setPageSize(size)
        setPageIndex(1)
    }

    const handleRowSelect = (checked: boolean, row: StaffUser) => {
        setSelectedRows((prev) =>
            checked
                ? [...prev.filter((s) => s.id !== row.id), row]
                : prev.filter((s) => s.id !== row.id),
        )
    }

    const handleAllRowSelect = (checked: boolean, rows: Row<StaffUser>[]) => {
        setSelectedRows(checked ? rows.map((r) => r.original) : [])
    }

    const handleEdit = (user: StaffUser) => {
        setEditing(user)
        setEditDrawerOpen(true)
    }

    const handleDeactivate = async () => {
        if (!deactivating) {
            return
        }
        try {
            await apiUpdateUser(deactivating.id, { is_active: false })
            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'users.toast.deactivated',
                        'User deactivated successfully!',
                    )}
                />,
            )
            setDeactivating(null)
            fetchUsers()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'users.toast.deactivateError',
                        'Could not deactivate user',
                    )}
                />,
            )
        }
    }

    const handleBulkDeactivate = async () => {
        const ids = selectedRows.map((user) => user.id)
        try {
            const results = await Promise.allSettled(
                ids.map((id) => apiUpdateUser(id, { is_active: false })),
            )
            const failed = results.filter(
                (result) => result.status === 'rejected',
            ).length
            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'users.toast.bulkDeactivated',
                        '{{n}} user(s) deactivated!',
                        { n: ids.length - failed },
                    )}
                />,
            )
            if (failed > 0) {
                toast.push(
                    <Notification
                        type="danger"
                        title={t(
                            'users.toast.bulkFailed',
                            '{{n}} update(s) failed',
                            { n: failed },
                        )}
                    />,
                )
            }
            setSelectedRows([])
            setBulkDeactivateOpen(false)
            fetchUsers()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'users.toast.bulkDeactivateError',
                        'Could not deactivate users',
                    )}
                />,
            )
            setBulkDeactivateOpen(false)
        }
    }

    const columns = useMemo<ColumnDef<StaffUser>[]>(
        () => [
            {
                header: t('users.columns.name', 'Name'),
                accessorKey: 'full_name',
                cell: (props) => <UserName row={props.row.original} />,
            },
            {
                header: t('users.columns.email', 'Email'),
                accessorKey: 'email',
                cell: (props) => (
                    <span className="heading-text">
                        {props.row.original.email}
                    </span>
                ),
            },
            {
                header: t('users.columns.phone', 'Phone'),
                accessorKey: 'phone',
                cell: (props) => (
                    <span className="heading-text text-nowrap">
                        {props.row.original.phone ?? '—'}
                    </span>
                ),
            },
            {
                header: t('users.columns.role', 'Role'),
                accessorKey: 'role.name',
                cell: (props) => (
                    <Tag className="capitalize">
                        {props.row.original.role?.name ?? '—'}
                    </Tag>
                ),
            },
            {
                header: t('users.columns.status', 'Status'),
                accessorKey: 'is_active',
                cell: (props) => (
                    <UserStatus active={props.row.original.is_active} />
                ),
            },
            {
                header: t('users.columns.lastLogin', 'Last login'),
                accessorKey: 'last_login_at',
                cell: (props) => (
                    <span className="heading-text text-nowrap">
                        {props.row.original.last_login_at
                            ? dayjs(props.row.original.last_login_at).format(
                                  'DD MMM YYYY',
                              )
                            : '—'}
                    </span>
                ),
            },
            {
                header: '',
                id: 'action',
                maxSize: 80,
                cell: (props) =>
                    can('users.update') ? (
                        <div className="flex items-center justify-center gap-1">
                            <Button
                                size="sm"
                                variant="link"
                                className="px-2 hover:text-gray-900 dark:hover:text-gray-100"
                                role="button"
                                title={t('users.actions.edit', 'Edit')}
                                onClick={() => handleEdit(props.row.original)}
                            >
                                <LiEdit className="text-base" />
                            </Button>
                            <Button
                                size="sm"
                                variant="link"
                                className="px-2 hover:text-error"
                                role="button"
                                title={t(
                                    'users.actions.deactivate',
                                    'Deactivate',
                                )}
                                onClick={() =>
                                    setDeactivating(props.row.original)
                                }
                            >
                                <LiTrash className="text-base" />
                            </Button>
                        </div>
                    ) : null,
            },
        ],
        [can, handleEdit, t],
    )

    return (
        <div>
            <Container className="">
                <div className="space-y-4">
                    <div>
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h4>{t('users.title', 'Users')}</h4>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {t('users.count', '{{n}} staff members', {
                                        n: total,
                                    })}
                                </p>
                            </div>
                        </div>
                    </div>

                    <OverflowTabs
                        tabList={tabs}
                        value={currentTab}
                        onChange={setCurrentTab}
                    />

                    {currentTab === 'users' && (
                        <div>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div className="w-full sm:w-auto sm:min-w-[250px] sm:flex-1">
                                    <DebouceInput
                                        placeholder={t(
                                            'users.search',
                                            'Search users…',
                                        )}
                                        prefix={
                                            <LuSearch className="text-lg" />
                                        }
                                        onChange={(e) => {
                                            setQ(e.target.value)
                                            setSelectedRows([])
                                            setPageIndex(1)
                                        }}
                                    />
                                </div>
                                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                                    <div className="w-full sm:w-48">
                                        <Select
                                            options={roleOptions}
                                            value={
                                                roleOptions.find(
                                                    (o) =>
                                                        o.value === roleFilter,
                                                ) ?? null
                                            }
                                            onChange={(option) => {
                                                setRoleFilter(
                                                    String(option?.value ?? ''),
                                                )
                                                setSelectedRows([])
                                                setPageIndex(1)
                                            }}
                                        />
                                    </div>
                                    {can('users.create') && (
                                        <Button
                                            variant="solid"
                                            className="w-full shrink-0 whitespace-nowrap sm:w-auto"
                                            onClick={() =>
                                                navigate(
                                                    `${APPS_PREFIX_PATH}/utilisateurs/ajouter`,
                                                )
                                            }
                                        >
                                            {t('users.addUser', 'Add user')}
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <div className="mt-4 mb-4">
                                <DataTable<StaffUser>
                                    compact
                                    selectable={can('users.update')}
                                    verticalDivider={{
                                        head: true,
                                        body: true,
                                    }}
                                    className="border-t border-b border-gray-200 dark:border-gray-700"
                                    columns={columns}
                                    data={users}
                                    noData={!loading && users.length === 0}
                                    skeletonAvatarColumns={[1]}
                                    skeletonAvatarProps={{
                                        width: 28,
                                        height: 28,
                                    }}
                                    loading={loading}
                                    checkboxChecked={(row) =>
                                        selectedRows.some(
                                            (selected) =>
                                                selected.id === row.id,
                                        )
                                    }
                                    pagingData={{
                                        total,
                                        pageIndex,
                                        pageSize,
                                    }}
                                    onPaginationChange={handlePageChange}
                                    onPageSizeChange={handlePageSizeChange}
                                    onRowSelect={handleRowSelect}
                                    onAllRowSelect={handleAllRowSelect}
                                />
                            </div>

                            <ActionBar
                                open={can('users.update') && selectedRows.length > 0}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium">
                                        <span className="heading-text font-semibold">
                                            {t(
                                                'users.selected',
                                                '{{n}} selected',
                                                { n: selectedRows.length },
                                            )}
                                        </span>
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            className={() =>
                                                'border-error ring-1 ring-error text-error hover:border-error hover:ring-error hover:text-error'
                                            }
                                            onClick={() =>
                                                setBulkDeactivateOpen(true)
                                            }
                                        >
                                            {t(
                                                'users.actions.deactivate',
                                                'Deactivate',
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </ActionBar>
                        </div>
                    )}

                    {currentTab === 'roles' && can('roles.view') && (
                        <RolesTab />
                    )}
                </div>
            </Container>

            <UserEditDrawer
                isOpen={editDrawerOpen}
                user={editing}
                onClose={() => {
                    setEditDrawerOpen(false)
                    setEditing(null)
                }}
                onSaved={fetchUsers}
            />

            <ConfirmDialog
                isOpen={Boolean(deactivating)}
                type="danger"
                title={t('users.deactivateDialog.title', 'Deactivate user')}
                onClose={() => setDeactivating(null)}
                onCancel={() => setDeactivating(null)}
                onConfirm={handleDeactivate}
                confirmText={t('users.actions.deactivate', 'Deactivate')}
                cancelText={t('common.cancel', 'Cancel')}
                confirmButtonProps={{
                    children: t('users.actions.deactivate', 'Deactivate'),
                }}
            >
                <p>
                    {t(
                        'users.deactivateDialog.message',
                        'Deactivate {{name}}? They will no longer be able to sign in to this agency.',
                        { name: deactivating?.full_name },
                    )}
                </p>
            </ConfirmDialog>

            <ConfirmDialog
                isOpen={bulkDeactivateOpen}
                type="danger"
                title={t('users.deactivateManyDialog.title', 'Deactivate users')}
                onClose={() => setBulkDeactivateOpen(false)}
                onCancel={() => setBulkDeactivateOpen(false)}
                onConfirm={handleBulkDeactivate}
                confirmText={t('users.actions.deactivate', 'Deactivate')}
                cancelText={t('common.cancel', 'Cancel')}
                confirmButtonProps={{
                    children: t('users.actions.deactivate', 'Deactivate'),
                }}
            >
                <p>
                    {t(
                        'users.deactivateManyDialog.message',
                        'Are you sure you want to deactivate {{n}} user(s)? They will no longer be able to sign in to this agency.',
                        { n: selectedRows.length },
                    )}
                </p>
            </ConfirmDialog>
        </div>
    )
}

export default ListeUtilisateurs
