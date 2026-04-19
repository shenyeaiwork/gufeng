const { PrismaClient } = require('@prisma/client');
const { exec } = require('child_process');
const promisify = require('util').promisify;
const execAsync = promisify(exec);

const prisma = new PrismaClient();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = 3103;

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 获取Yahoo价格
async function getYahooQuote(symbol) {
  try {
    const { stdout } = await execAsync(`python3 -c "
import requests
try:
    url = 'https://query1.finance.yahoo.com/v8/finance/chart/${symbol}'
    r = requests.get(url, headers={'User-Agent': 'Mozilla/5.0'}, timeout=5).json()
    if r.get('chart',{}).get('result'):
        print(r['chart']['result'][0]['meta'].get('regularMarketPrice',0))
except: print(0)
"`);
    return parseFloat(stdout.trim()) || 0;
  } catch (e) { return 0; }
}

// 获取A股价格
async function getCNQuote(code) {
  try {
    const c = code.startsWith('6') ? `sh${code}` : `sz${code}`;
    const { stdout } = await execAsync(`python3 -c "
import requests
try:
    url = 'https://qt.gtimg.cn/q=${c}'
    r = requests.get(url, timeout=3).text
    if r:
        d = r.split('~')
        if len(d) > 3:
            print(d[3])
except: print(0)
"`);
    return parseFloat(stdout.trim()) || 0;
  } catch (e) { return 0; }
}

app.get('/health', async (req, res) => res.json({ status: 'ok' }));

// Longbridge账户余额
app.get('/api/account/balance', async (req, res) => {
  try {
    const { stdout } = await execAsync('python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py balance');
    const data = JSON.parse(stdout);
    if (data.success) {
      // 转换为统一格式
      const bal = data.data[0];
      res.json({
        success: true,
        data: {
          cash: bal.total_cash,
          currency: bal.currency,
          buyPower: bal.buy_power,
          source: 'longbridge'
        }
      });
    } else {
      res.json(data);
    }
  } catch(e) { res.json({ success: false, error: e.message }); }
});

// Longbridge持仓
app.get('/api/account/positions', async (req, res) => {
  try {
    const { stdout } = await execAsync('python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py positions');
    res.json(JSON.parse(stdout));
  } catch(e) { res.json({ success: false, error: e.message }); }
});

// Longbridge订单
app.get('/api/account/orders', async (req, res) => {
  try {
    const { stdout } = await execAsync('python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py orders');
    res.json(JSON.parse(stdout));
  } catch(e) { res.json({ success: false, error: e.message }); }
});

// Longbridge下单
app.post('/api/trade/order', async (req, res) => {
  try {
    const { symbol, quantity, side, price } = req.body;
    if (!symbol || !quantity || !side) {
      return res.json({ success: false, error: 'Missing params' });
    }
    
    const cmd = `python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py ${side} ${symbol} ${quantity}${price ? ' ' + price : ''}`;
    const { stdout } = await execAsync(cmd);
    const data = JSON.parse(stdout);
    
    if (data.success) {
      res.json({ success: true, orderId: data.data[0], message: `订单已提交: ${side} ${quantity}股 ${symbol}` });
    } else {
      res.json(data);
    }
  } catch(e) { res.json({ success: false, error: e.message }); }
});

// 监控状态 (使用Longbridge数据)
app.get('/api/monitor/status', async (req, res) => {
  try {
    // 获取Longbridge持仓
    const { stdout: posStdout } = await execAsync('python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py positions');
    const posData = JSON.parse(posStdout);
    const positions = posData.success ? posData.data : [];
    
    // 获取Longbridge余额
    const { stdout: balStdout } = await execAsync('python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/longbridge_trade.py balance');
    const balData = JSON.parse(balStdout);
    const balance = balData.success ? balData.data[0] : { total_cash: 0 };
    
    const quotes = {};
    let totalPnL = 0;
    
    // 获取美股价格
    for (const p of positions) {
      const symbol = p.symbol.replace('.US', '');
      const price = await getYahooQuote(symbol);
      if (price) {
        quotes[p.symbol] = { price, currency: 'USD' };
        totalPnL += (price - p.avg_cost) * p.quantity;
      }
    }
    
    res.json({
      success: true,
      data: {
        account: {
          name: 'Longbridge实盘',
          cash: balance.total_cash,
          currency: balance.currency,
          totalAsset: balance.total_cash + totalPnL,
          buyPower: balance.buy_power
        },
        positions: positions.map(p => ({
          symbol: p.symbol,
          quantity: p.quantity,
          avgCost: p.avg_cost,
          currentPrice: quotes[p.symbol]?.price || p.avg_cost,
          pnl: ((quotes[p.symbol]?.price || p.avg_cost) - p.avg_cost) * p.quantity
        })),
        quotes: quotes,
        lastUpdate: new Date().toISOString()
      }
    });
  } catch(e) { res.json({ success: false, error: e.message }); }
});

app.listen(PORT, () => console.log(`🚀 ${PORT}`));
