<?php

namespace App\Enums;

/**
 * Overhead categories for the agency itself — no vehicle attached. These are
 * kept separate from ExpenseType because car-level costs feed per-car margin
 * and document sync, which must never see rent or internet bills.
 */
enum AgencyExpenseType: string
{
    case Internet = 'internet';
    case Phones = 'phones';
    case Subscriptions = 'subscriptions';
    case Rent = 'rent';
    case Utilities = 'utilities';
    case Salaries = 'salaries';
    case Marketing = 'marketing';
    case Accounting = 'accounting';
    case OfficeSupplies = 'office_supplies';
    case OtherOverhead = 'other_overhead';
}
