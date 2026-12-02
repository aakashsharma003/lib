'use server';

import crypto from 'crypto';
import prisma from '@/lib/prisma';

const SECRET_KEY = process.env.ENCRYPTION_KEY || 'ideahub_secure_key_12345678901234';

// Generate a deterministic, mathematically secure 11-char signature 
// to perfectly mimick YouTube URL structures
function generateSignature(videoId) {
    const hash = crypto.createHmac('sha256', SECRET_KEY).update(videoId).digest('base64url');
    // Return exactly 11 characters
    return hash.substring(0, 11);
}

export async function createSecureVideoLink(videoId) {
    try {
        if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
        const encryptedId = generateSignature(videoId);

        // Signature is deterministic, so a single indexed lookup tells us if it's registered.
        const existing = await prisma.secureVideo.findUnique({
            where: { encryptedId },
            select: { id: true }
        });
        if (existing) return encryptedId;

        try {
            await prisma.secureVideo.create({ data: { videoId, encryptedId } });
        } catch (e) {
            // P2002 = another request registered it concurrently — that's fine.
            if (e?.code !== 'P2002') throw e;
        }
        return encryptedId;
    } catch (error) {
        console.error("Encryption Error:", error);
        return null;
    }
}

export async function verifySecureVideoLink(encryptedId) {
    try {
        if (!encryptedId) return null;

        // 1. Verify it exists in the Database (Anti-Injection layer)
        const record = await prisma.secureVideo.findUnique({
            where: { encryptedId }
        });

        if (!record) {
            console.log(`[Security] Blocked unverified URL injection attempt: ${encryptedId}`);
            return null;
        }

        // 2. Mathematically Verify constraint via Secret Key
        const expectedSignature = generateSignature(record.videoId);

        // 3. Cryptographic confirmation matches DB
        if (expectedSignature !== encryptedId) {
            return null; // Forged or manipulated
        }

        return record.videoId; // Returns the actual YouTube videoId
    } catch (error) {
        console.error("Signature verification failed. Invalid or manipulated token.", error);
        return null;
    }
}
