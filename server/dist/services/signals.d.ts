export interface Signal {
    code: string;
    name: string;
    type: 'buy' | 'sell' | 'hold';
    strength: 'strong' | 'medium' | 'weak';
    reasons: string[];
    price: number;
    ma5?: number | null;
    ma10?: number | null;
    ma20?: number | null;
    change: number;
    pe?: number | null;
    peScore?: number;
    peLevel?: string;
    industry?: string;
    timestamp: Date;
}
export declare function analyzeStockSignals(code: string): Promise<Signal | null>;
export declare function scanAllSignals(): Promise<Signal[]>;
export declare function getBuyRecommendations(limit?: number): Promise<Signal[]>;
export declare function getSellWarnings(limit?: number): Promise<Signal[]>;
//# sourceMappingURL=signals.d.ts.map