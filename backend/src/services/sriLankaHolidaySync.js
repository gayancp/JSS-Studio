import Holiday from '../models/Holiday.js';

const HOLIDAY_SOURCE = 'https://skysuitepos.github.io/lk-holidays';

const holidayType = (categories = []) => (
    categories.some((category) => typeof category === 'string' && category.toLowerCase() === 'poya')
        ? 'poya'
        : 'public'
);

export const syncSriLankaHolidays = async (year) => {
    const response = await fetch(`${HOLIDAY_SOURCE}/${year}.json`, {
        signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
        throw new Error(`Sri Lanka holiday feed returned ${response.status} for ${year}`);
    }

    const holidays = await response.json();
    if (!Array.isArray(holidays)) {
        throw new Error(`Sri Lanka holiday feed returned invalid data for ${year}`);
    }

    const operations = holidays.flatMap((holiday) => {
        if (!holiday || typeof holiday !== 'object') return [];
        const start = new Date(`${holiday.start}T00:00:00.000Z`);
        const end = new Date(`${holiday.end}T00:00:00.000Z`);
        if (!holiday.uid || !holiday.summary || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
            return [];
        }
        const categories = Array.isArray(holiday.categories) ? holiday.categories : [];

        const dates = [];
        for (const date = new Date(start); date < end; date.setUTCDate(date.getUTCDate() + 1)) {
            const day = date.toISOString().slice(0, 10);
            dates.push({
                updateOne: {
                    filter: {
                        $or: [
                            { sourceId: `${year}:${holiday.uid}:${day}` },
                            { name: holiday.summary, date: new Date(`${day}T00:00:00.000Z`) },
                        ],
                    },
                    update: {
                        $set: {
                            name: holiday.summary,
                            date: new Date(`${day}T00:00:00.000Z`),
                            type: holidayType(categories),
                            description: `Sri Lanka ${categories.join(', ') || 'public'} holiday`,
                            isActive: true,
                            deletedAt: null,
                        },
                    },
                    upsert: true,
                },
            });
        }
        return dates;
    });

    if (operations.length) {
        await Holiday.bulkWrite(operations);
    }
    return operations.length;
};

export const syncUpcomingSriLankaHolidays = async () => {
    const currentYear = new Date().getFullYear();
    await Promise.all([currentYear, currentYear + 1].map(async (year) => {
        try {
            const count = await syncSriLankaHolidays(year);
            console.log(`✓ Synced ${count} Sri Lanka holidays for ${year}`);
        } catch (error) {
            console.error(`Failed to sync Sri Lanka holidays for ${year}:`, error.message);
        }
    }));
};
