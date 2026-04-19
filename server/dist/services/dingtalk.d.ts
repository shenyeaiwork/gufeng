/**
 * 钉钉消息推送服务
 * 用于推送交易信号、告警等
 */
interface SignalMessage {
    type: 'buy' | 'sell' | 'hold' | 'option' | 'alert';
    symbol: string;
    strategy: string;
    action: string;
    price?: number;
    quantity?: number;
    reason?: string;
    confidence?: number;
}
/**
 * 发送交易信号到钉钉
 */
export declare function sendSignalToDingTalk(signal: SignalMessage): Promise<boolean>;
/**
 * 发送每日复盘报告
 */
export declare function sendDailyReport(data: {
    totalAsset: number;
    todayProfit: number;
    todayProfitPercent: number;
    positions: Array<{
        symbol: string;
        profit: number;
        profitPercent: number;
    }>;
    signals: Array<{
        symbol: string;
        action: string;
    }>;
}): Promise<boolean>;
/**
 * 发送风险告警
 */
export declare function sendRiskAlert(alert: {
    type: 'drawdown' | 'loss' | 'volatility' | 'api_error';
    message: string;
    level: 'warning' | 'critical';
    data?: any;
}): Promise<boolean>;
/**
 * 发送期权策略信号（每周一提醒）
 */
export declare function sendOptionSignal(data: {
    symbol: string;
    strategy: string;
    strike: number;
    premium: number;
    expiry: string;
}): Promise<boolean>;
export {};
//# sourceMappingURL=dingtalk.d.ts.map