import { useMemo } from 'react'
import Button from '@/components/ui/Button'
import DebouceInput from '@/components/shared/DebouceInput'
import PopoverFilter from '@/components/shared/PopoverFilter'
import UsersAvatarGroup from '@/components/shared/UsersAvatarGroup'
import PeriodPicker from '@/components/shared/PeriodPicker'
import ProjectTab from '@/components/view/ProjectTab'
import { useScrumboardStore } from '../store/scrumboardStore'
import { useApplyDefaultPeriod } from '../../useDefaultPeriodRange'
import useResponsive from '@/utils/hooks/useResponsive'
import useScrumboard from '../hooks/useScrumboardData'
import useTranslation from '@/utils/hooks/useTranslation'
import localizeGroupName from '@/utils/localizeGroupName'
import { LiSearch, LiSetting4, LiAdd } from '@/icons'

const ScrumboardHeader = () => {
    const { projectMeta, columns } = useScrumboard()
    const { t } = useTranslation()

    const { larger, smaller } = useResponsive()

    const setQuery = useScrumboardStore((state) => state.setQuery)
    const setDisplayedColumns = useScrumboardStore(
        (state) => state.setDisplayedColumns,
    )
    const displayedColumns = useScrumboardStore(
        (state) => state.displayedColumns,
    )
    const setColumnDialog = useScrumboardStore((state) => state.setColumnDialog)
    const dateRange = useScrumboardStore((state) => state.dateRange)
    const dateRangeTouched = useScrumboardStore(
        (state) => state.dateRangeTouched,
    )
    const setDateRange = useScrumboardStore((state) => state.setDateRange)

    useApplyDefaultPeriod(dateRange, dateRangeTouched, setDateRange)

    const columnOptions = useMemo(
        () =>
            columns.map((col) => ({
                label: localizeGroupName(t, col.name),
                value: col.id,
            })),
        [columns, t],
    )

    const handleAddColumn = () => {
        setColumnDialog({
            open: true,
            type: 'add',
        })
    }

    const renderActionSection = () => (
        <div className="my-2 flex flex-col gap-2 md:flex-row md:items-center">
            <DebouceInput
                className="w-full md:max-w-xs"
                placeholder={t('tasks.header.search')}
                prefix={<LiSearch />}
                onChange={(e) => setQuery(e.target.value)}
            />
            <div className="flex flex-col gap-2 md:ml-auto md:flex-row md:items-center">
                <PopoverFilter
                    data={columnOptions}
                    placement="bottom-end"
                    title={
                        <span className="flex items-center justify-center gap-2 whitespace-nowrap">
                            <LiSetting4 className="text-lg" />{' '}
                            <span>{t('tasks.header.filter')}</span>
                        </span>
                    }
                    value={displayedColumns}
                    onChange={(data) => {
                        setDisplayedColumns(data.map((item) => item.value))
                    }}
                />
                <Button
                    icon={<LiAdd />}
                    variant="subtle"
                    className="w-full shrink-0 whitespace-nowrap md:w-auto"
                    onClick={handleAddColumn}
                >
                    {t('tasks.header.addColumn')}
                </Button>
            </div>
        </div>
    )

    return (
        <div className="pt-4 px-4 border-b border-gray-200 dark:border-gray-800 ">
            {projectMeta && (
                <>
                    <div className="flex flex-col md:flex-row md:justify-between gap-4">
                        <div>
                            <h4 className="">{t('tasks.project.title')}</h4>
                            <p className="mt-2">{t('tasks.project.subtitle')}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <UsersAvatarGroup
                                users={projectMeta.participantMembers}
                            />
                            <PeriodPicker
                                value={dateRange}
                                onChange={setDateRange}
                            />
                        </div>
                    </div>
                    <div className="mt-4">
                        <ProjectTab tabListClass="lg:border-0 lg:mx-0 -mx-4">
                            {larger.lg && renderActionSection()}
                        </ProjectTab>
                        {smaller.lg && renderActionSection()}
                    </div>
                </>
            )}
        </div>
    )
}

export default ScrumboardHeader
