import redis, { redisAvailable, reportRedisFailure } from "@/lib/redis";

export async function POST(req) {
    try {
        if (!redisAvailable()) return Response.json({ count: 1 });

        const body = await req.json();
        const { videoId, userId, action } = body;

        if (!videoId || !userId) {
            return Response.json({ count: 1 }, { status: 400 });
        }

        const setKey = `live_viewers:${videoId}`;
        const heartbeatKey = `heartbeat:${videoId}:${userId}`;

        // Single pipelined round-trip instead of 3-4 sequential Redis calls.
        const pipe = redis.pipeline();
        if (action === "leave") {
            // "leave" is sent by sendBeacon on page unload
            pipe.srem(setKey, userId).del(heartbeatKey).scard(setKey);
            const results = await pipe.exec();
            return Response.json({ count: results[2] ?? 0, success: true });
        }

        // Default: "join" action — add user to viewer set
        pipe.sadd(setKey, userId).set(heartbeatKey, "1", { ex: 35 }).expire(setKey, 86400).scard(setKey);
        const results = await pipe.exec();
        return Response.json({ count: results[3] ?? 1 });
    } catch (error) {
        reportRedisFailure(error);
        return Response.json({ count: 1 }, { status: 500 });
    }
}
