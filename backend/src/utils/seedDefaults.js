import UnitOfMeasure from '../models/UnitOfMeasure.js';
import Category from '../models/Category.js';
import CustomerGroup from '../models/CustomerGroup.js';
import Warehouse from '../models/Warehouse.js';
import User from '../models/User.js';
import CompanySettings from '../models/CompanySettings.js';
import { syncUpcomingSriLankaHolidays } from '../services/sriLankaHolidaySync.js';

const defaultUoms = [
    { name: 'Piece', symbol: 'pc', type: 'count' },
    { name: 'Box', symbol: 'box', type: 'count' },
    { name: 'Carton', symbol: 'ctn', type: 'count' },
    { name: 'Dozen', symbol: 'dz', type: 'count' },
    { name: 'Pair', symbol: 'pr', type: 'count' },
    { name: 'Kilogram', symbol: 'kg', type: 'weight' },
    { name: 'Gram', symbol: 'g', type: 'weight' },
    { name: 'Metric Ton', symbol: 'MT', type: 'weight' },
    { name: 'Pound', symbol: 'lb', type: 'weight' },
    { name: 'Liter', symbol: 'L', type: 'volume' },
    { name: 'Milliliter', symbol: 'ml', type: 'volume' },
    { name: 'Meter', symbol: 'm', type: 'length' },
    { name: 'Centimeter', symbol: 'cm', type: 'length' },
    { name: 'Foot', symbol: 'ft', type: 'length' },
    { name: 'Square Meter', symbol: 'sqm', type: 'area' },
    { name: 'Hour', symbol: 'hr', type: 'time' },
];

const defaultCategories = [
    { name: 'General', code: 'GEN', type: 'both', displayOrder: 1 },
    { name: 'Food & Beverage', code: 'FNB', type: 'product', displayOrder: 2 },
    { name: 'Electronics', code: 'ELEC', type: 'product', displayOrder: 3 },
    { name: 'Textiles', code: 'TEXT', type: 'product', displayOrder: 4 },
    { name: 'Chemicals', code: 'CHEM', type: 'both', displayOrder: 5 },
    { name: 'Packaging Materials', code: 'PKG', type: 'raw_material', displayOrder: 6 },
];

const defaultCustomerGroups = [
    {
        name: 'Platinum',
        code: 'PLAT',
        description: 'Top-tier distributors with largest volumes',
        defaultPaymentTerms: { type: 'credit', creditDays: 45, defaultCreditLimit: 1000000 },
        defaultDiscountPercent: 12,
        priority: 100,
        color: '#6366f1',
    },
    {
        name: 'Gold',
        code: 'GOLD',
        description: 'Established wholesalers',
        defaultPaymentTerms: { type: 'credit', creditDays: 30, defaultCreditLimit: 500000 },
        defaultDiscountPercent: 8,
        priority: 75,
        color: '#f59e0b',
    },
    {
        name: 'Silver',
        code: 'SILV',
        description: 'Regular wholesale customers',
        defaultPaymentTerms: { type: 'credit', creditDays: 15, defaultCreditLimit: 200000 },
        defaultDiscountPercent: 5,
        priority: 50,
        color: '#94a3b8',
    },
    {
        name: 'Standard',
        code: 'STD',
        description: 'General customers, no credit terms',
        defaultPaymentTerms: { type: 'cod', creditDays: 0, defaultCreditLimit: 0 },
        defaultDiscountPercent: 0,
        priority: 10,
        color: '#64748b',
    },
];

const defaultWarehouse = {
    warehouseCode: 'MAIN',
    name: 'Main Warehouse',
    type: 'main',
    address: {
        line1: 'Configure address in settings',
        city: 'Colombo',
        country: 'Sri Lanka',
    },
    zones: [
        { code: 'RCV', name: 'Receiving Zone', type: 'receiving' },
        { code: 'STG', name: 'Storage Zone', type: 'storage' },
        { code: 'DSP', name: 'Dispatch Zone', type: 'dispatch' },
    ],
    capabilities: {
        canShipDirectly: true,
        canReceiveGoods: true,
    },
    isDefault: true,
    isActive: true,
};

const seedAdminUser = async () => {
    const existing = await User.countDocuments();
    if (existing > 0) {
        console.log('✓ Users already exist, skipping admin seed');
        return;
    }

    await User.create({
        firstName: 'Admin',
        lastName: 'User',
        email: 'admin@example.com',
        phone: '+94771234567',
        password: 'Admin123!',
        role: 'admin',
    });

    console.log('✓ Seeded default admin user (admin@example.com)');
};

export const seedDefaults = async () => {
    try {
        const uomCount = await UnitOfMeasure.countDocuments();
        if (uomCount === 0) {
            await UnitOfMeasure.insertMany(defaultUoms);
            console.log(`✓ Seeded ${defaultUoms.length} Units of Measure`);
        }

        const catCount = await Category.countDocuments();
        if (catCount === 0) {
            await Category.insertMany(defaultCategories);
            console.log(`✓ Seeded ${defaultCategories.length} default Categories`);
        }

        // ADD THIS BLOCK:
        const groupCount = await CustomerGroup.countDocuments();
        if (groupCount === 0) {
            await CustomerGroup.insertMany(defaultCustomerGroups);
            console.log(`✓ Seeded ${defaultCustomerGroups.length} Customer Groups`);
        }

        const warehouseCount = await Warehouse.countDocuments();
        if (warehouseCount === 0) {
            await Warehouse.create(defaultWarehouse);
            console.log(`✓ Seeded default Warehouse (MAIN)`);
        }

        await seedAdminUser();
        await syncUpcomingSriLankaHolidays();

        const existingSettings = await CompanySettings.findOne();
        if (!existingSettings) {
            await CompanySettings.create({
                companyName: 'JSS Studio',
                email: 'jssstudio@gmail.com',
                tagline: 'HARDWARE & WHOLESALE MANAGEMENT',
                receiptFooterMessage: 'THANK YOU FOR YOUR BUSINESS!\nPLEASE VISIT AGAIN.',
            });
            console.log('✓ Seeded default Company Settings (JSS Studio)');
        } else if (!existingSettings.companyName || existingSettings.companyName === 'YOUR COMPANY NAME' || existingSettings.companyName === 'RC Traders' || existingSettings.companyName === 'Asipbook' || existingSettings.companyName === 'New Gunasinghe Hardware') {
            existingSettings.companyName = 'JSS Studio';
            if (!existingSettings.email || existingSettings.email === 'gunasinghehardware@gmail.com') {
                existingSettings.email = 'jssstudio@gmail.com';
            }
            await existingSettings.save();
            console.log('✓ Updated Company Settings name to JSS Studio');
        } else if (!existingSettings.email) {
            existingSettings.email = 'jssstudio@gmail.com';
            await existingSettings.save();
        }

    } catch (error) {
        console.error('Seed error:', error.message);
    }
};