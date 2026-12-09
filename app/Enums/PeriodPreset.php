<?php

namespace App\Enums;

/**
 * Quick windows offered by the workspace date-range filter. The agency's
 * default decides which one is pre-selected on every filter; staff can still
 * change it to any preset or a custom range.
 */
enum PeriodPreset: string
{
    case Today = 'today';
    case Week = 'week';
    case Month = 'month';
    case Quarter = 'quarter';
    case Year = 'year';
}
