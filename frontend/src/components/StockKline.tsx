import { useEffect, useRef, useState } from 'react'
import * as echarts from 'echarts'
import axios from 'axios'

interface KlineData {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
  ma5?: number | null
  ma10?: number | null
  ma20?: number | null
}

interface StockKlineProps {
  code: string
  name?: string
}

export default function StockKline({ code, name }: StockKlineProps) {
  const chartRef = useRef<HTMLDivElement>(null)
  const chartInstance = useRef<echarts.ECharts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [signals, setSignals] = useState<string[]>([])

  useEffect(() => {
    if (!chartRef.current) return

    const fetchKline = async () => {
      try {
        setLoading(true)
        setError(null)
        
        const res = await axios.get(`/api/stocks/${code}/kline?days=120`)
        if (res.data.success) {
          const klines: KlineData[] = res.data.data.klines
          renderChart(klines)
          analyzeSignals(klines)
        } else {
          setError(res.data.error || '获取数据失败')
        }
      } catch (e: any) {
        setError(e.message || '网络错误')
      } finally {
        setLoading(false)
      }
    }

    fetchKline()

    return () => {
      chartInstance.current?.dispose()
    }
  }, [code])

  const analyzeSignals = (klines: KlineData[]) => {
    const sigs: string[] = []
    if (klines.length < 3) return

    const today = klines[klines.length - 1]
    const yesterday = klines[klines.length - 2]

    // MA5/M10金叉死叉
    if (today.ma5 && today.ma10 && yesterday.ma5 && yesterday.ma10) {
      if (yesterday.ma5 <= yesterday.ma10 && today.ma5 > today.ma10) {
        sigs.push('📈 MA5金叉MA10 - 短期走强')
      }
      if (yesterday.ma5 >= yesterday.ma10 && today.ma5 < today.ma10) {
        sigs.push('📉 MA5死叉MA10 - 短期走弱')
      }
    }

    // 突破MA20
    if (today.ma20 && yesterday.ma20) {
      if (yesterday.close <= yesterday.ma20 && today.close > today.ma20) {
        sigs.push('⬆️ 突破MA20 - 趋势转强')
      }
      if (yesterday.close >= yesterday.ma20 && today.close < today.ma20) {
        sigs.push('⬇️ 跌破MA20 - 趋势转弱')
      }
    }

    // 涨跌幅
    const change = ((today.close - yesterday.close) / yesterday.close * 100)
    if (change > 5) {
      sigs.push(`🚀 大涨 ${change.toFixed(2)}%`)
    } else if (change < -5) {
      sigs.push(`⚠️ 大跌 ${change.toFixed(2)}%`)
    }

    setSignals(sigs)
  }

  const renderChart = (klines: KlineData[]) => {
    if (!chartRef.current) return

    if (chartInstance.current) {
      chartInstance.current.dispose()
    }

    chartInstance.current = echarts.init(chartRef.current)

    const dates = klines.map(k => k.date)
    const ohlc = klines.map(k => [k.open, k.close, k.low, k.high])
    const volumes = klines.map(k => k.volume)
    const ma5 = klines.map(k => k.ma5)
    const ma10 = klines.map(k => k.ma10)
    const ma20 = klines.map(k => k.ma20)

    const option: echarts.EChartsOption = {
      title: {
        text: `${name || code} K线图`,
        left: 'center',
        top: 10,
        textStyle: { color: '#fff', fontSize: 16 }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: 'rgba(30,30,30,0.9)',
        borderColor: '#333',
        textStyle: { color: '#fff' },
        formatter: function (params: any) {
          const data = params[0]
          const idx = data.dataIndex
          const k = klines[idx]
          const change = idx > 0 ? ((k.close - klines[idx-1].close) / klines[idx-1].close * 100).toFixed(2) : '0.00'
          const changeColor = parseFloat(change) >= 0 ? '#f5455c' : '#0aae4a'
          return `
            <div style="padding: 8px;">
              <div style="font-weight:bold;margin-bottom:5px;">${k.date}</div>
              <div>开盘: ${k.open.toFixed(2)}</div>
              <div>收盘: <span style="color:${changeColor}">${k.close.toFixed(2)} (${change}%)</span></div>
              <div>最高: ${k.high.toFixed(2)}</div>
              <div>最低: ${k.low.toFixed(2)}</div>
              <div>成交量: ${(k.volume/10000).toFixed(0)}万</div>
            </div>
          `
        }
      },
      legend: {
        data: ['K线', 'MA5', 'MA10', 'MA20'],
        bottom: 10,
        textStyle: { color: '#999' }
      },
      grid: [
        { left: '10%', right: '8%', top: '15%', height: '50%' },
        { left: '10%', right: '8%', top: '70%', height: '15%' }
      ],
      xAxis: [
        { type: 'category', data: dates, gridIndex: 0, axisLine: { lineStyle: { color: '#444' } }, axisLabel: { color: '#999' } },
        { type: 'category', data: dates, gridIndex: 1, axisLine: { lineStyle: { color: '#444' } }, axisLabel: { show: false } }
      ],
      yAxis: [
        { scale: true, gridIndex: 0, splitLine: { lineStyle: { color: '#333' } }, axisLabel: { color: '#999' } },
        { scale: true, gridIndex: 1, splitLine: { show: false }, axisLabel: { show: false } }
      ],
      dataZoom: [
        { type: 'inside', xAxisIndex: [0, 1], start: 50, end: 100 },
        { type: 'slider', xAxisIndex: [0, 1], bottom: 30, height: 20, borderColor: '#444', fillerColor: 'rgba(100,100,100,0.3)' }
      ],
      series: [
        {
          name: 'K线',
          type: 'candlestick',
          data: ohlc,
          itemStyle: {
            color: '#f5455c',
            color0: '#0aae4a',
            borderColor: '#f5455c',
            borderColor0: '#0aae4a'
          }
        },
        {
          name: 'MA5',
          type: 'line',
          data: ma5,
          smooth: true,
          lineStyle: { width: 1, color: '#f5a623' },
          symbol: 'none'
        },
        {
          name: 'MA10',
          type: 'line',
          data: ma10,
          smooth: true,
          lineStyle: { width: 1, color: '#7ed321' },
          symbol: 'none'
        },
        {
          name: 'MA20',
          type: 'line',
          data: ma20,
          smooth: true,
          lineStyle: { width: 1, color: '#4a90d9' },
          symbol: 'none'
        },
        {
          name: '成交量',
          type: 'bar',
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: volumes,
          itemStyle: {
            color: function (params) {
              const idx = params.dataIndex
              if (idx === 0) return '#666'
              return klines[idx].close >= klines[idx-1].close ? '#f5455c' : '#0aae4a'
            }
          }
        }
      ]
    }

    chartInstance.current.setOption(option)

    // 响应式
    const handleResize = () => chartInstance.current?.resize()
    window.addEventListener('resize', handleResize)
  }

  if (loading) {
    return <div className="card text-center py-20">加载K线数据...</div>
  }

  if (error) {
    return <div className="card text-center py-20 text-red-400">{error}</div>
  }

  return (
    <div className="card">
      <div ref={chartRef} style={{ width: '100%', height: 450 }} />
      
      {signals.length > 0 && (
        <div className="mt-4 p-3 bg-gray-700/50 rounded">
          <h4 className="text-sm text-gray-400 mb-2">🔍 技术信号</h4>
          <div className="flex flex-wrap gap-2">
            {signals.map((s, i) => (
              <span key={i} className="px-2 py-1 bg-gray-600 rounded text-sm">{s}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
