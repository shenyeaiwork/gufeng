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
    marketFactor?: number;
    policyFactor?: number;
    combinedScore?: number;
}
export declare function analyzeStockSignalsV2(code: string): Promise<Signal | null>;
export declare function scanAllSignalsV2(): Promise<Signal[]>;
declare const _default: {
    analyzeStockSignalsV2: typeof analyzeStockSignalsV2;
    scanAllSignalsV2: typeof scanAllSignalsV2;
};
export default _default;
//# sourceMappingURL=signalsV2.d.ts.map