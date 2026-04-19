// 导入美股3年历史数据到数据库
import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

// 美股代码到名称的映射
const US_STOCK_NAMES: Record<string, string> = {
  'AAPL': '苹果',
  'MSFT': '微软',
  'GOOGL': '谷歌',
  'AMZN': '亚马逊',
  'NVDA': '英伟达',
  'TSLA': '特斯拉',
  'META': 'Meta',
  'JPM': '摩根大通',
  'BAC': '美国银行',
  'GS': '高盛',
  'WMT': '沃尔玛',
  'PG': '宝洁',
  'KO': '可口可乐',
  'MCD': '麦当劳',
  'NKE': '耐克',
  'JNJ': '强生',
  'UNH': '联合健康',
  'PFE': '辉瑞',
  'BA': '波音',
  'CAT': '卡特彼勒',
}

async function main() {
  console.log('========== 开始导入美股3年历史数据 ==========\n')
  
  const tmpDir = '/tmp'
  const files = fs.readdirSync(tmpDir).filter(f => f.startsWith('us_kline_') && f.endsWith('.json') && !f.includes('summary'))
  
  console.log(`找到 ${files.length} 个数据文件\n`)
  
  let totalStocks = 0
  let newStocks = 0
  let newKlines = 0
  
  for (const file of files) {
    const code = file.replace('us_kline_', '').replace('.json', '')
    const filePath = path.join(tmpDir, file)
    
    console.log(`处理 ${code} (${US_STOCK_NAMES[code] || code})...`)
    
    // 读取K线数据
    const klines = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    console.log(`  - 加载 ${klines.length} 条K线数据`)
    
    // 获取或创建股票
    let stock = await prisma.stock.findUnique({ where: { code } })
    if (!stock) {
      stock = await prisma.stock.create({
        data: {
          code,
          name: US_STOCK_NAMES[code] || code,
          market: 'us',
        }
      })
      newStocks++
      console.log(`  ✓ 创建股票记录`)
    } else {
      console.log(`  ✓ 股票已存在`)
    }
    
    // 批量导入K线
    let imported = 0
    const batchSize = 100
    
    for (let i = 0; i < klines.length; i += batchSize) {
      const batch = klines.slice(i, i + batchSize)
      
      for (const k of batch) {
        try {
          await prisma.kline.upsert({
            where: { 
              stockId_date: { 
                stockId: stock.id, 
                date: k.date 
              } 
            },
            create: {
              stockId: stock.id,
              date: k.date,
              open: k.open,
              close: k.close,
              high: k.high,
              low: k.low,
              volume: k.volume,
              amount: k.turnover / 10000,
            },
            update: {
              open: k.open,
              close: k.close,
              high: k.high,
              low: k.low,
              volume: k.volume,
              amount: k.turnover / 10000,
            }
          })
          imported++
        } catch (e) {
          // skip
        }
      }
    }
    
    totalStocks++
    newKlines += imported
    console.log(`  ✓ 导入完成: ${imported} 条\n`)
  }
  
  console.log('========== 导入统计 ==========')
  console.log(`股票总数: ${totalStocks} (新增 ${newStocks})`)
  console.log(`K线总数: ${newKlines} 条已导入`)
  
  // 验证数据
  const dbStockCount = await prisma.stock.count()
  const dbKlineCount = await prisma.kline.count()
  const usKlineCount = await prisma.kline.count({
    where: {
      stock: { market: 'us' }
    }
  })
  
  console.log('\n========== 数据库验证 ==========')
  console.log(`总股票数量: ${dbStockCount}`)
  console.log(`总K线数量: ${dbKlineCount}`)
  console.log(`美股K线数量: ${usKlineCount}`)
  
  await prisma.$disconnect()
  console.log('\n✓ 导入完成！')
}

main().catch(e => {
  console.error('导入失败:', e)
  process.exit(1)
})
