import { useEffect, useMemo, useState } from 'react'
import Dialog from '@/components/ui/Dialog'
import Button from '@/components/ui/Button'
import Scroll from '@/components/ui/Scroll'
import DebouceInput from '@/components/shared/DebouceInput'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { LuSearch } from 'react-icons/lu'
import { LiCross } from '@/icons'
import {
    apiGetPermissionCatalog,
    apiUpdateRole,
} from '@/services/LocationService'
import type { PermissionModule, Role } from '@/@types/location'
import PermissionChecklist, { hasStarPermission } from './PermissionChecklist'
import { apiErrorMessage } from './shared'
import useTranslation from '@/utils/hooks/useTranslation'

type ManagePermissionsDialogProps = {
    isOpen: boolean
    role: Role | null
    onClose: () => void
    onSaved: () => void
}

const ManagePermissionsDialog = ({
    isOpen,
    role,
    onClose,
    onSaved,
}: ManagePermissionsDialogProps) => {
    const { t } = useTranslation()
    const [catalog, setCatalog] = useState<PermissionModule[]>([])
    const [permissions, setPermissions] = useState<string[]>([])
    const [search, setSearch] = useState('')
    const [saving, setSaving] = useState(false)

    const isMaster = hasStarPermission(role?.permissions ?? [])

    useEffect(() => {
        if (isOpen && role) {
            setPermissions(role.permissions ?? [])
            setSearch('')
            apiGetPermissionCatalog()
                .then((res) => setCatalog(res ?? []))
                .catch(() => setCatalog([]))
        }
    }, [isOpen, role])

    const changed = useMemo(() => {
        if (!role) {
            return false
        }
        const current = [...permissions].sort().join('|')
        const original = [...(role.permissions ?? [])].sort().join('|')
        return current !== original
    }, [permissions, role])

    const handleSave = async () => {
        if (!role || permissions.length === 0) {
            return
        }
        setSaving(true)
        try {
            await apiUpdateRole(role.id, { permissions })
            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'roles.permissions.updated',
                        'Permissions updated!',
                    )}
                />,
            )
            onSaved()
            onClose()
        } catch (error) {
            toast.push(
                <Notification
                    type="danger"
                    title={apiErrorMessage(
                        error,
                        t(
                            'roles.permissions.updateError',
                            'Could not update permissions',
                        ),
                    )}
                />,
            )
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog
            isOpen={isOpen}
            onClose={onClose}
            closable={false}
            width={900}
            className="max-h-[90dvh] overflow-y-auto"
        >
            {role && (
                <div className="flex flex-col">
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <h5 className="break-words text-base font-semibold leading-snug dark:text-gray-100">
                                {t(
                                    'roles.permissions.title',
                                    'Manage Permissions for “{{name}}”',
                                    { name: role.name },
                                )}
                            </h5>
                            <p className="line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
                                {t(
                                    'roles.permissions.subtitle',
                                    'Grant or revoke actions per module. Changes are saved for the whole agency at once.',
                                )}
                            </p>
                        </div>
                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-shrink-0 sm:justify-end">
                            <Button
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() =>
                                    setPermissions(role.permissions ?? [])
                                }
                                disabled={!changed || saving}
                            >
                                {t('common.cancel', 'Cancel')}
                            </Button>
                            <Button
                                variant="solid"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={handleSave}
                                loading={saving}
                                disabled={!changed || permissions.length === 0}
                            >
                                {t(
                                    'roles.permissions.save',
                                    'Save Changes',
                                )}
                            </Button>
                            <Button
                                variant="subtle"
                                size="sm"
                                className="shrink-0"
                                onClick={onClose}
                                icon={<LiCross className="text-2xl" />}
                            />
                        </div>
                    </div>
                    <div className="border-b border-gray-200 pb-4 dark:border-gray-800">
                        <div className="px-4">
                            <DebouceInput
                                placeholder={t(
                                    'roles.permissions.search',
                                    'Search permissions…',
                                )}
                                prefix={<LuSearch className="text-lg" />}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-gray-400 dark:text-gray-500">
                                    {t(
                                        'roles.permissions.selectedCount',
                                        '{{n}} grant(s) selected',
                                        { n: permissions.length },
                                    )}
                                </span>
                                {isMaster && (
                                    <span className="text-xs text-primary">
                                        {t(
                                            'roles.permissions.fullAccess',
                                            'Full access (*)',
                                        )}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    <Scroll.FlexSize
                        edgeShadow
                        className="max-h-[calc(100dvh-330px)] px-4 sm:max-h-[calc(100dvh-250px)]"
                    >
                        <PermissionChecklist
                            catalog={catalog}
                            permissions={permissions}
                            onChange={setPermissions}
                            search={search}
                            locked={isMaster}
                        />
                    </Scroll.FlexSize>
                </div>
            )}
        </Dialog>
    )
}

export default ManagePermissionsDialog
