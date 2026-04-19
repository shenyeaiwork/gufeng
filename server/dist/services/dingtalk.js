"use strict";
/**
 * 钉钉消息推送服务
 * 用于推送交易信号、告警等
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSignalToDingTalk = sendSignalToDingTalk;
exports.sendDailyReport = sendDailyReport;
exports.sendRiskAlert = sendRiskAlert;
exports.sendOptionSignal = sendOptionSignal;
const axios_1 = __importDefault(require("axios"));
// 钉钉机器人 Webhook（需要配置）
const DINGTALK_WEBHOOK = process.env.DINGTALK_WEBHOOK || '';
/**
 * 发送交易信号到钉钉
 */
async function sendSignalToDingTalk(signal) {
    if (!DINGTALK_WEBHOOK) {
        console.log('⚠️ 钉钉Webhook未配置，跳过推送');
        return false;
    }
    try {
        const typeEmoji = {
            buy: '🟢',
            sell: '🔴',
            hold: '🟡',
            option: '🟣',
            alert: '⚠️'
        };
        const message = {
            msgtype: 'markdown',
            markdown: {
                title: `${typeEmoji[signal.type]} ${signal.symbol} 交易信号`,
                text: `### ${typeEmoji[signal.type]} ${signal.symbol} 交易信号

**策略**: ${signal.strategy}
**动作**: ${signal.action}
**价格**: ${signal.price || 'N/A'}
**数量**: ${signal.quantity || 'N/A'}
**原因**: ${signal.reason || 'N/A'}
**置信度**: ${signal.confidence ? (signal.confidence * 100).toFixed(0) + '%' : 'N/A'}

---
⏰ ${new Date().toLocaleString('zh-CN')}
📊 [查看详情](https://gufeng.aiwork.wiki)`
            }
        };
        await axios_1.default.post(DINGTALK_WEBHOOK, message);
        console.log(`✅ 钉钉推送成功: ${signal.symbol} ${signal.action}`);
        return true;
    }
    catch (error) {
        console.error('❌ 钉钉推送失败:', error);
        return false;
    }
}
/**
 * 发送每日复盘报告
 */
async function sendDailyReport(data) {
    if (!DINGTALK_WEBHOOK) {
        console.log('⚠️ 钉钉Webhook未配置，跳过推送');
        return false;
    }
    try {
        const profitEmoji = data.todayProfit >= 0 ? '📈' : '📉';
        const profitColor = data.todayProfit >= 0 ? '盈利' : '亏损';
        const positionText = data.positions
            .map(p => `- ${p.symbol}: ${p.profit >= 0 ? '+' : ''}${p.profitPercent.toFixed(2)}%`)
            .join('\n');
        const signalText = data.signals
            .map(s => `- ${s.symbol}: ${s.action}`)
            .join('\n');
        const message = {
            msgtype: 'markdown',
            markdown: {
                title: `📊 股疯每日复盘`,
                text: `### 📊 股疯每日复盘

**总资产**: ¥${data.totalAsset.toLocaleString()}
${profitEmoji} **今日${profitColor}**: ${data.todayProfit >= 0 ? '+' : ''}¥${data.todayProfit.toFixed(2)} (${data.todayProfitPercent >= 0 ? '+' : ''}${data.todayProfitPercent.toFixed(2)}%)

**持仓表现**:
${positionText || '无持仓'}

**今日信号**:
${signalText || '无信号'}

---
⏰ ${new Date().toLocaleString('zh-CN')}
📊 [查看详情](https://gufeng.aiwork.wiki)`
            }
        };
        await axios_1.default.post(DINGTALK_WEBHOOK, message);
        console.log('✅ 每日复盘推送成功');
        return true;
    }
    catch (error) {
        console.error('❌ 每日复盘推送失败:', error);
        return false;
    }
}
/**
 * 发送风险告警
 */
async function sendRiskAlert(alert) {
    if (!DINGTALK_WEBHOOK) {
        console.log('⚠️ 钉钉Webhook未配置，跳过推送');
        return false;
    }
    try {
        const levelEmoji = alert.level === 'critical' ? '🚨' : '⚠️';
        const message = {
            msgtype: 'markdown',
            markdown: {
                title: `${levelEmoji} 风险告警`,
                text: `### ${levelEmoji} 风险告警

**类型**: ${alert.type}
**级别**: ${alert.level}
**信息**: ${alert.message}

${alert.data ? `**详情**:\n\`\`\`\n${JSON.stringify(alert.data, null, 2)}\n\`\`\`` : ''}

---
⏰ ${new Date().toLocaleString('zh-CN')}
📊 [查看详情](https://gufeng.aiwork.wiki)`
            }
        };
        await axios_1.default.post(DINGTALK_WEBHOOK, message);
        console.log('✅ 风险告警推送成功');
        return true;
    }
    catch (error) {
        console.error('❌ 风险告警推送失败:', error);
        return false;
    }
}
/**
 * 发送期权策略信号（每周一提醒）
 */
async function sendOptionSignal(data) {
    return sendSignalToDingTalk({
        type: 'option',
        symbol: data.symbol,
        strategy: data.strategy,
        action: `卖出 $${data.strike} Call`,
        price: data.premium,
        reason: `到期日: ${data.expiry}`,
        confidence: 0.8
    });
}
