interface RebalanceLog {
    date: string;
    type: 'weekly' | 'monthly' | 'quarterly' | 'adhoc';
    beforePositions: PositionInfo[];
    afterPositions: PositionInfo[];
    trades: TradeAction[];
    reason: string;
}
interface PositionInfo {
    code: string;
    name: string;
    quantity: number;
    avgCost: number;
    currentValue: number;
    profit: number;
    profitPercent: number;
}
interface TradeAction {
    action: 'buy' | 'sell';
    code: string;
    name: string;
    quantity: number;
    price: number;
    reason: string;
}
export declare function getCurrentPositions(): Promise<PositionInfo[]>;
export declare function weeklyRebalance(): Promise<RebalanceLog>;
export declare function monthlyRebalance(): Promise<RebalanceLog>;
export declare function generateRebalanceReport(log: RebalanceLog): Promise<string>;
export {};
//# sourceMappingURL=rebalance.d.ts.map