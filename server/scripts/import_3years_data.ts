// 导入3年历史数据到数据库
import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

// 股票代码到名称的映射
const STOCK_NAMES: Record<string, string> = {
  '600519': '贵州茅台',
  '000858': '五粮液',
  '601318': '中国平安',
  '600036': '招商银行',
  '000001': '平安银行',
  '300750': '宁德时代',
  '002415': '海康威视',
  '601012': '隆基绿能',
  '002594': '比亚迪',
  '600438': '通威股份',
  '000333': '美的集团',
  '000651': '格力电器',
  '603259': '药明康德',
  '300760': '迈瑞医疗',
  '688981': '中芯国际',
  '002371': '北方华创',
  '603501': '韦尔股份',
  '600900': '长江电力',
  '601899': '紫金矿业',
  '000002': '万科A',
}

async function main() {
  console.log('========== 开始导入3年历史数据 ==========\n')
  
  const tmpDir = '/tmp'
  const files = fs.readdirSync(tmpDir).filter(f => f.startsWith('kline_3years_') && f.endsWith('.json'))
  
  console.log(`找到 ${files.length} 个数据文件\n`)
  
  let totalStocks = 0
  let totalKlines = 0
  let newStocks = 0
  let newKlines = 0
  
  for (const file of files) {
    const code = file.replace('kline_3years_', '').replace('.json', '')
    const filePath = path.join(tmpDir, file)
    
    console.log(`\n处理 ${code} (${STOCK_NAMES[code] || code})...`)
    
    // 读取K线数据
    const klines = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    console.log(`  - 加载 ${klines.length} 条K线数据`)
    
    // 获取或创建股票
    let stock = await prisma.stock.findUnique({ where: { code } })
    if (!stock) {
      stock = await prisma.stock.create({
        data: {
          code,
          name: STOCK_NAMES[code] || code,
          market: code.startsWith('6') ? 'sh' : code.startsWith('3') ? 'sz' : 'sz',
        }
      })
      newStocks++
      console.log(`  ✓ 创建股票记录`)
    } else {
      console.log(`  ✓ 股票已存在`)
    }
    
    // 批量导入K线
    let imported = 0
    let skipped = 0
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
              amount: k.turnover / 10000, // 转换为万元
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
          skipped++
        }
      }
      
      // 进度显示
      if ((i + batchSize) % 500 === 0 || i + batchSize >= klines.length) {
        console.log(`  - 进度: ${Math.min(i + batchSize, klines.length)}/${klines.length}`)
      }
    }
    
    totalStocks++
    totalKlines += klines.length
    newKlines += imported
    console.log(`  ✓ 导入完成: ${imported} 条，跳过: ${skipped} 条`)
  }
  
  console.log('\n========== 导入统计 ==========')
  console.log(`股票总数: ${totalStocks} (新增 ${newStocks})`)
  console.log(`K线总数: ${totalKlines} (新增/更新 ${newKlines})`)
  
  // 验证数据
  const dbStockCount = await prisma.stock.count()
  const dbKlineCount = await prisma.kline.count()
  const oldestKline = await prisma.kline.orderBy({ date: 'asc' }).first()
  const newestKline = await prisma.kline.orderBy({ date: 'desc' }).first()
  
  console.log('\n========== 数据库验证 ==========')
  console.log(`股票数量: ${dbStockCount}`)
  console.log(`K线数量: ${dbKlineCount}`)
  console.log(`时间范围: ${oldestKline?.date} ~ ${newestKline?.date}`)
  
  await prisma.$disconnect()
  console.log('\n✓ 导入完成！')
}

main().catch(e => {
  console.error('导入失败:', e)
  process.exit(1)
})
