export interface CategoryMeta {
  icon: string
  color: string
}

// 同 backend/db.py 種子分類一致（7 類）
export const CATEGORY_META: Record<string, CategoryMeta> = {
  飲食: { icon: '🍜', color: '#596168' },
  交通: { icon: '🚇', color: '#68727a' },
  購物: { icon: '🛍️', color: '#7f8890' },
  旅遊: { icon: '✈️', color: '#9aa3ab' },
  娛樂訂閱: { icon: '🎬', color: '#b6bdc1' },
  居住帳單: { icon: '🏠', color: '#d3dade' },
  AI工具: { icon: '🤖', color: '#707a82' },
  其他: { icon: '📦', color: '#8b959d' },
}

export const CATEGORY_NAMES = Object.keys(CATEGORY_META)

export const PAYMENT_METHODS = ['現金', '信用卡', '八達通', '轉數快', 'Apple Pay', '其他']

export const SOURCE_MARK: Record<string, string> = {
  收據圖: '📷',
  銀行截圖: '🏦',
  文字: '⌨️',
}
