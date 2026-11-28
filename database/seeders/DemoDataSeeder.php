<?php

namespace Database\Seeders;

use App\Enums\CarStatus;
use App\Enums\ClientSource;
use App\Enums\FuelType;
use App\Enums\PricingType;
use App\Enums\TransmissionType;
use App\Models\Agency;
use App\Models\Brand;
use App\Models\Car;
use App\Models\CarCategory;
use App\Models\CarModel;
use App\Models\Client;
use App\Models\Extra;
use Illuminate\Database\Seeder;

/**
 * Optional starter catalog for the agency, so the API has real-looking data
 * the moment it is seeded (brands, models, categories, extras, cars and a
 * few clients). Every row is idempotent (keyed on its business identity) and
 * belongs to the seeded agency. Delete this seeder from DatabaseSeeder when
 * you want a clean slate.
 */
class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $agency = Agency::query()->firstOrFail();

        $brands = collect([
        'Dacia' => [
            'Duster', 'Logan', 'Sandero', 'Jogger', 'Lodgy', 'Dokker'
        ],
        'Renault' => [
            'Clio', 'Megane', 'Captur', 'Kadjar', 'Kangoo', 'Express'
        ],
        'Peugeot' => [
            '208', '301', '308', '2008', '3008', '5008', 'Partner'
        ],
        'Citroën' => [
            'C3', 'C4', 'C-Elysée', 'C5 Aircross', 'Berlingo'
        ],
        'Volkswagen' => [
            'Golf', 'Polo', 'Passat', 'Tiguan', 'T-Roc', 'Touareg', 'Caddy'
        ],
        'Toyota' => [
            'Yaris', 'Corolla', 'Camry', 'C-HR', 'RAV4', 'Land Cruiser', 'Hilux'
        ],
        'Hyundai' => [
            'i10', 'i20', 'i30', 'Accent', 'Elantra', 'Tucson', 'Santa Fe'
        ],
        'Kia' => [
            'Picanto', 'Rio', 'Ceed', 'Cerato', 'Sportage', 'Sorento'
        ],
        'Ford' => [
            'Fiesta', 'Focus', 'Mondeo', 'Puma', 'Kuga', 'Ranger'
        ],
        'Fiat' => [
            '500', 'Panda', 'Tipo', '500X', 'Doblo'
        ],
        'Nissan' => [
            'Micra', 'Juke', 'Qashqai', 'X-Trail', 'Navara'
        ],
        'Opel' => [
            'Corsa', 'Astra', 'Insignia', 'Crossland', 'Grandland'
        ],
        'Mercedes-Benz' => [
            'Classe A', 'Classe C', 'Classe E', 'GLA', 'GLC', 'GLE', 'Vito'
        ],
        'BMW' => [
            'Serie 1', 'Serie 2', 'Serie 3', 'Serie 5', 'X1', 'X3', 'X5'
        ],
        'Audi' => [
            'A1', 'A3', 'A4', 'A6', 'Q3', 'Q5', 'Q7'
        ],
        'Land Rover' => [
            'Range Rover Evoque', 'Range Rover Sport', 'Defender', 'Discovery'
        ],
        'Jeep' => [
            'Renegade', 'Compass', 'Cherokee', 'Grand Cherokee', 'Wrangler'
        ],
        'Mitsubishi' => [
            'ASX', 'Outlander', 'Pajero', 'L200'
        ],
        'Skoda' => [
            'Fabia', 'Octavia', 'Superb', 'Karoq', 'Kodiaq'
        ],
        'Seat' => [
            'Ibiza', 'Leon', 'Arona', 'Ateca'
        ],
        'Suzuki' => [
            'Swift', 'Baleno', 'Vitara', 'Jimny', 'S-Cross'
        ],
        'Mazda' => [
            'Mazda 2', 'Mazda 3', 'CX-3', 'CX-5', 'CX-30'
        ],
        'Chevrolet' => [
            'Spark', 'Aveo', 'Cruze', 'Captiva'
        ],
        'Honda' => [
            'Civic', 'Accord', 'CR-V', 'HR-V'
        ],
        'Isuzu' => [
            'D-Max', 'MU-X'
        ],
    ]);

        foreach ($brands as $brandName => $models) {
            $brand = Brand::firstOrCreate(['name' => $brandName]);

            foreach ($models as $modelName) {
                CarModel::firstOrCreate(
                    ['brand_id' => $brand->id, 'name' => $modelName],
                );
            }
        }

        $categories = [
            [
                'name' => 'Economy',
                'description' => 'Affordable and fuel-efficient compact cars, ideal for city driving and short trips.',
            ],
            [
                'name' => 'Compact',
                'description' => 'Comfortable compact cars with extra space, perfect for couples and small families.',
            ],
            [
                'name' => 'Sedan',
                'description' => 'Spacious and comfortable sedans, ideal for business trips and long-distance travel.',
            ],
            [
                'name' => 'SUV',
                'description' => 'Versatile SUVs offering extra space, comfort, and performance for city and outdoor trips.',
            ],
            [
                'name' => 'Luxury',
                'description' => 'Premium vehicles offering superior comfort, advanced features, and an exclusive driving experience.',
            ],
            [
                'name' => 'Premium',
                'description' => 'High-end vehicles combining performance, technology, and exceptional comfort.',
            ],
            [
                'name' => 'Van & Minibus',
                'description' => 'Spacious passenger vehicles ideal for families, groups, and airport transfers.',
            ],
            [
                'name' => '4x4 & Off-Road',
                'description' => 'Powerful four-wheel-drive vehicles designed for mountain roads, desert trips, and off-road adventures.',
            ],
            [
                'name' => 'Pickup',
                'description' => 'Versatile pickup trucks suitable for cargo transportation and outdoor activities.',
            ],
            [
                'name' => 'Electric',
                'description' => 'Fully electric vehicles offering quiet, efficient, and environmentally friendly mobility.',
            ],
            [
                'name' => 'Hybrid',
                'description' => 'Fuel-efficient hybrid vehicles combining electric and combustion engine technology.',
            ],
        ];

        $categoryModels = [];

        foreach ($categories as $category) {
            $categoryModels[$category['name']] = CarCategory::firstOrCreate(
                ['name' => $category['name']],
                ['description' => $category['description']],
            );
        }

        // Assign category models.
        $economy = $categoryModels['Economy'];
        $compact = $categoryModels['Compact'];
        $sedan = $categoryModels['Sedan'];
        $suv = $categoryModels['SUV'];
        $luxury = $categoryModels['Luxury'];
        $fourByFour = $categoryModels['4x4 & Off-Road'];
        $van = $categoryModels['Van & Minibus'];

        $cars = [
        // Economy
        [
            'brand' => 'Dacia', 'model' => 'Logan', 'category' => $economy,
            'registration_number' => '12345-A-10', 'year' => 2022,
            'color' => 'White', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 250.00, 'purchase_price' => 145000.00,
        ],
        [
            'brand' => 'Dacia', 'model' => 'Sandero', 'category' => $economy,
            'registration_number' => '23456-B-2', 'year' => 2023,
            'color' => 'Silver', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Petrol,
            'daily_price' => 280.00, 'purchase_price' => 154000.00,
        ],
        [
            'brand' => 'Renault', 'model' => 'Clio', 'category' => $economy,
            'registration_number' => '34567-C-28', 'year' => 2024,
            'color' => 'Black', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Petrol,
            'daily_price' => 320.00, 'purchase_price' => 178000.00,
        ],
        [
            'brand' => 'Hyundai', 'model' => 'i10', 'category' => $economy,
            'registration_number' => '56789-E-15', 'year' => 2023,
            'color' => 'Red', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Petrol,
            'daily_price' => 230.00, 'purchase_price' => 125000.00,
        ],

        // Compact
        [
            'brand' => 'Peugeot', 'model' => '208', 'category' => $compact,
            'registration_number' => '67890-F-20', 'year' => 2023,
            'color' => 'Grey', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 350.00, 'purchase_price' => 185000.00,
        ],
        [
            'brand' => 'Volkswagen', 'model' => 'Polo', 'category' => $compact,
            'registration_number' => '78901-G-11', 'year' => 2024,
            'color' => 'White', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Petrol,
            'daily_price' => 400.00, 'purchase_price' => 210000.00,
        ],

        // Sedan
        [
            'brand' => 'Dacia', 'model' => 'Logan', 'category' => $sedan,
            'registration_number' => '89012-H-5', 'year' => 2022,
            'color' => 'Grey', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 300.00, 'purchase_price' => 145000.00,
        ],
        [
            'brand' => 'Toyota', 'model' => 'Corolla', 'category' => $sedan,
            'registration_number' => '90123-J-3', 'year' => 2024,
            'color' => 'Black', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Hybrid,
            'daily_price' => 600.00, 'purchase_price' => 290000.00,
        ],

        // SUV
        [
            'brand' => 'Dacia', 'model' => 'Duster', 'category' => $suv,
            'registration_number' => '45678-D-7', 'year' => 2023,
            'color' => 'Blue', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Manual, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 450.00, 'purchase_price' => 220000.00,
        ],
        [
            'brand' => 'Hyundai', 'model' => 'Tucson', 'category' => $suv,
            'registration_number' => '11223-K-14', 'year' => 2024,
            'color' => 'White', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 650.00, 'purchase_price' => 310000.00,
        ],
        [
            'brand' => 'Kia', 'model' => 'Sportage', 'category' => $suv,
            'registration_number' => '22334-L-9', 'year' => 2023,
            'color' => 'Black', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 600.00, 'purchase_price' => 285000.00,
        ],

        // 4x4
        [
            'brand' => 'Toyota', 'model' => 'Land Cruiser', 'category' => $fourByFour,
            'registration_number' => '33445-M-12', 'year' => 2022,
            'color' => 'White', 'seats_count' => 7,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 1800.00, 'purchase_price' => 750000.00,
        ],
        [
            'brand' => 'Jeep', 'model' => 'Wrangler', 'category' => $fourByFour,
            'registration_number' => '44556-N-6', 'year' => 2023,
            'color' => 'Green', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Petrol,
            'daily_price' => 1600.00, 'purchase_price' => 650000.00,
        ],

        // Luxury
        [
            'brand' => 'Mercedes-Benz', 'model' => 'Classe C', 'category' => $luxury,
            'registration_number' => '55667-P-8', 'year' => 2023,
            'color' => 'Black', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 1200.00, 'purchase_price' => 480000.00,
        ],
        [
            'brand' => 'BMW', 'model' => 'Serie 5', 'category' => $luxury,
            'registration_number' => '66778-R-4', 'year' => 2024,
            'color' => 'Grey', 'seats_count' => 5,
            'transmission_type' => TransmissionType::Automatic, 'fuel_type' => FuelType::Diesel,
            'daily_price' => 1500.00, 'purchase_price' => 620000.00,
        ],
    ];

        foreach ($cars as $car) {
            $brand = Brand::where('name', $car['brand'])->firstOrFail();
            $model = CarModel::where('brand_id', $brand->id)->where('name', $car['model'])->firstOrFail();

            Car::firstOrCreate(
                ['agency_id' => $agency->id, 'registration_number' => $car['registration_number']],
                [
                    'agency_id' => $agency->id,
                    'brand_id' => $brand->id,
                    'model_id' => $model->id,
                    'category_id' => $car['category']->id,
                    'vin' => null,
                    'year' => $car['year'],
                    'color' => $car['color'],
                    'seats_count' => $car['seats_count'],
                    'doors_count' => 4,
                    'transmission_type' => $car['transmission_type'],
                    'fuel_type' => $car['fuel_type'],
                    'daily_price' => $car['daily_price'],
                    'purchase_price' => $car['purchase_price'],
                    'initial_mileage' => 25000,
                    'current_mileage' => 25000,
                    'current_fuel_level' => 100,
                    'status' => CarStatus::Available,
                    'is_active' => true,
                ],
            );
        }

        $extras = [
        // Equipment & Accessories
        [
            'name' => 'GPS navigation',
            'default_price' => 30.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Baby seat',
            'default_price' => 25.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Booster seat',
            'default_price' => 20.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Child car seat',
            'default_price' => 25.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Wi-Fi hotspot',
            'default_price' => 50.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Phone holder',
            'default_price' => 10.00,
            'pricing_type' => PricingType::Daily,
        ],

        // Additional Services
        [
            'name' => 'Additional driver',
            'default_price' => 40.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Airport pickup',
            'default_price' => 150.00,
            'pricing_type' => PricingType::Fixed,
        ],
        [
            'name' => 'Airport drop-off',
            'default_price' => 150.00,
            'pricing_type' => PricingType::Fixed,
        ],
        [
            'name' => 'Hotel delivery',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Fixed,
        ],
        [
            'name' => 'Out-of-hours delivery',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Fixed,
        ],

        // Insurance & Protection
        [
            'name' => 'Full insurance',
            'default_price' => 150.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Reduced excess coverage',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Roadside assistance',
            'default_price' => 50.00,
            'pricing_type' => PricingType::Daily,
        ],

        // Other Services
        [
            'name' => 'Unlimited mileage',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Daily,
        ],
        [
            'name' => 'Fuel service',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Fixed,
        ],
        [
            'name' => 'Car cleaning',
            'default_price' => 100.00,
            'pricing_type' => PricingType::Fixed,
        ],
    ];

        foreach ($extras as $extra) {
            Extra::firstOrCreate(
                ['agency_id' => $agency->id, 'name' => $extra['name']],
                [
                    'agency_id' => $agency->id,
                    'name' => $extra['name'],
                    'default_price' => $extra['default_price'],
                    'pricing_type' => $extra['pricing_type'],
                    'is_active' => true,
                ],
            );
        }

        $clients = [
        [
            'first_name' => 'Youssef', 'last_name' => 'El Amrani',
            'phone' => '+212 661 111 111',
            'email' => 'youssef.elamrani@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-88412',
            'source' => ClientSource::Whatsapp,
        ],
        [
            'first_name' => 'Sophie', 'last_name' => 'Martin',
            'phone' => '+33 6 12 34 56 78',
            'email' => 'sophie.martin@example.fr',
            'nationality' => 'Française',
            'driving_license_number' => 'F-567890',
            'source' => ClientSource::Facebook,
        ],
        [
            'first_name' => 'Karim', 'last_name' => 'Bennani',
            'phone' => '+212 662 222 222',
            'email' => 'karim.bennani@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-91230',
            'source' => ClientSource::Referral,
        ],
        [
            'first_name' => 'Mohamed', 'last_name' => 'Ait Lahcen',
            'phone' => '+212 663 333 333',
            'email' => 'mohamed.aitlahcen@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-72341',
            'source' => ClientSource::Website,
        ],
        [
            'first_name' => 'Fatima', 'last_name' => 'Zahraoui',
            'phone' => '+212 664 444 444',
            'email' => 'fatima.zahraoui@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-65432',
            'source' => ClientSource::Instagram,
        ],
        [
            'first_name' => 'Lucas', 'last_name' => 'Bernard',
            'phone' => '+33 6 23 45 67 89',
            'email' => 'lucas.bernard@example.fr',
            'nationality' => 'Française',
            'driving_license_number' => 'FR-782341',
            'source' => ClientSource::Website,
        ],
        [
            'first_name' => 'Ahmed', 'last_name' => 'Tazi',
            'phone' => '+212 665 555 555',
            'email' => 'ahmed.tazi@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-34567',
            'source' => ClientSource::Whatsapp,
        ],
        [
            'first_name' => 'Marco', 'last_name' => 'Rossi',
            'phone' => '+39 333 123 4567',
            'email' => 'marco.rossi@example.it',
            'nationality' => 'Italienne',
            'driving_license_number' => 'IT-456789',
            'source' => ClientSource::Google,
        ],
        [
            'first_name' => 'Emma', 'last_name' => 'Wilson',
            'phone' => '+44 7700 900123',
            'email' => 'emma.wilson@example.co.uk',
            'nationality' => 'Britannique',
            'driving_license_number' => 'UK-AB123456',
            'source' => ClientSource::Booking,
        ],
        [
            'first_name' => 'Omar', 'last_name' => 'Lahlou',
            'phone' => '+212 666 777 777',
            'email' => 'omar.lahlou@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-56789',
            'source' => ClientSource::Referral,
        ],
        [
            'first_name' => 'Carlos', 'last_name' => 'Garcia',
            'phone' => '+34 612 345 678',
            'email' => 'carlos.garcia@example.es',
            'nationality' => 'Espagnole',
            'driving_license_number' => 'ES-12345678',
            'source' => ClientSource::Facebook,
        ],
        [
            'first_name' => 'Nadia', 'last_name' => 'El Fassi',
            'phone' => '+212 667 888 888',
            'email' => 'nadia.elfassi@example.ma',
            'nationality' => 'Marocaine',
            'driving_license_number' => 'DL-89123',
            'source' => ClientSource::Instagram,
        ],
    ];

        foreach ($clients as $client) {
            Client::firstOrCreate(
                ['agency_id' => $agency->id, 'phone' => $client['phone']],
                [
                    'agency_id' => $agency->id,
                    'first_name' => $client['first_name'],
                    'last_name' => $client['last_name'],
                    'phone' => $client['phone'],
                    'email' => $client['email'],
                    'nationality' => $client['nationality'],
                    'driving_license_number' => $client['driving_license_number'],
                    'source' => $client['source'],
                    'is_active' => true,
                ],
            );
        }
    }
}