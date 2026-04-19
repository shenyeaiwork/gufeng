import { PrismaClient } from '@prisma/client';
declare const prisma: PrismaClient<import(".prisma/client").Prisma.PrismaClientOptions, never, import("@prisma/client/runtime/library").DefaultArgs>;
export declare function syncStockList(): Promise<number>;
export declare function syncKline(code: string, market?: 'sh' | 'sz', days?: number): Promise<number>;
export declare function syncHotStocksKline(): Promise<number>;
export declare function syncMarketBrief(): Promise<{
    id: string;
    date: string;
    shIndex: number | null;
    szIndex: number | null;
    cybIndex: number | null;
    upCount: number | null;
    downCount: number | null;
    limitUp: number | null;
    limitDown: number | null;
    northMoney: number | null;
    hotSectors: string | null;
    summary: string | null;
    suggestion: string | null;
    createdAt: Date;
} | null>;
export declare function runFullSync(): Promise<void>;
export { prisma };
//# sourceMappingURL=sync.d.ts.map