<?php

namespace App\Enums;

enum ClientSource: string
{
    case Facebook = 'facebook';
    case Whatsapp = 'whatsapp';
    case Instagram = 'instagram';
    case Website = 'website';
    case Google = 'google';
    case Booking = 'booking';
    case Referral = 'referral';
    case Phone = 'phone';
    case WalkIn = 'walk_in';
    case Other = 'other';
}