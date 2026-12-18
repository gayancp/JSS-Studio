import mongoose from 'mongoose';

let cached = globalThis.__mongooseCache;
if (!cached) {
    cached = globalThis.__mongooseCache = { conn: null, promise: null };
}

const connectDB = async () => {
    if (cached.conn) {
        return cached.conn;
    }

    if (!cached.promise) {
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb+srv://gayanchinthaka1010_db_user:Y3RfSwUUXCL1pttj@cluster0.wdshxys.mongodb.net/jssstudio';
        cached.promise = mongoose.connect(mongoUri).then((conn) => {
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
