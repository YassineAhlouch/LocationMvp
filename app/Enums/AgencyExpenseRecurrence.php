<?php

namespace App\Enums;

/**
 * Descriptive billing rhythm for agency overhead. No scheduler is attached:
 * each payment is still recorded as its own ledger row, and next_due_date is
 * only a reminder for the next one.
 */
enum AgencyExpenseRecurrence: string
{
    case None = 'none';
    case Monthly = 'monthly';
    case Quarterly = 'quarterly';
    case Yearly = 'yearly';

    public function requiresNextDueDate(): bool
    {
        return $this !== self::None;
    }
}
