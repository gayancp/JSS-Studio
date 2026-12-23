import mongoose from 'mongoose';
import dns from 'node:dns';

const DEFAULT_FALLBACK_DNS = ['8.8.8.8', '8.8.4.4'];

const isDnsRefusedError = (error) =>
    error?.code === 'ECONNREFUSED' &&
    (error?.syscall === 'querySrv' ||
        error?.syscall === 'queryTxt' ||
        /query(Srv|Txt) ECONNREFUSED/i.test(error?.message || ''));

const connectWithDnsFallback = async (mongoUri) => {
    try {
        return await mongoose.connect(mongoUri);
    } catch (error) {
        if (mongoUri.startsWith('mongodb+srv://') && isDnsRefusedError(error)) {
            const fallbackServers = process.env.MONGO_DNS_SERVERS
                ? process.env.MONGO_DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean)
                : DEFAULT_FALLBACK_DNS;
            if (fallbackServers.length > 0) {
                console.warn(
                    `! DNS SRV lookup refused by [${dns.getServers().join(', ')}]; retrying with [${fallbackServers.join(', ')}]`
                );
                dns.setServers(fallbackServers);
                return await mongoose.connect(mongoUri);
            }
        }
        throw error;
    }
};

let cached = globalThis.__mongooseCache;
if (!cached) {
    cached = globalThis.__mongooseCache = { conn: null, promise: null };
}

const connectDB = async () => {
    if (cached.conn) {
        return cached.conn;
    }

    if (!cached.promise) {
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
        if (!mongoUri) {
            const err = new Error('MONGO_URI environment variable is not set');
            console.error(`✗ MongoDB Connection Error: ${err.message}`);
            if (!process.env.VERCEL) {
                process.exit(1);
            }
            throw err;
        }

        cached.promise = connectWithDnsFallback(mongoUri).then((conn) => {
            console.log(`✓ MongoDB Connected: ${conn.connection.host}`);
            return conn;
        });
    }

    try {
        cached.conn = await cached.promise;
        return cached.conn;
    } catch (error) {
        cached.promise = null;
        console.error(`✗ MongoDB Connection Error: ${error.message}`);
        if (!process.env.VERCEL) {
            process.exit(1);
        }
        throw error;
    }
};

export default connectDB;
