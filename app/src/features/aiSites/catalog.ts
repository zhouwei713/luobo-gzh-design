export type AiSiteCategory =
  | '会员与中转'
  | '写作与对话'
  | 'AI 绘画与设计'
  | 'AI 视频与音频'
  | '编程与效率';

export interface AiSiteEntry {
  id: string;
  name: string;
  url: string;
  category: AiSiteCategory;
  badge: string;
  iconText: string;
  accent: string;
  description: string;
  tags: string[];
  featured?: boolean;
}

/**
 * 精选 AI 网站清单：后续新增站点只需往此数组追加对象即可。
 */
export const AI_SITES_CATALOG: AiSiteEntry[] = [
  {
    id: 'ai-member-recharge',
    name: 'AI 会员充值网站',
    url: 'https://scai88.cn/AH6WESKM',
    category: '会员与中转',
    badge: '会员充值',
    iconText: '充',
    accent: '#0f766e',
    description: '便捷办理主流 AI 平台会员订阅与充值服务，省去海外卡支付烦恼，即充即用。',
    tags: ['AI 会员', '订阅充值', '精选推荐'],
    featured: true,
  },
  {
    id: 'ai-api-relay',
    name: 'AI 中转站',
    url: 'https://dazi.co/login?i=cd304877',
    category: '会员与中转',
    badge: 'API 中转',
    iconText: '转',
    accent: '#1d5fa7',
    description: '稳定高速的 OpenAI / Claude / Gemini 等多模型 API 中转聚合服务，可直接填进工作台「个人 AI 设置」使用。',
    tags: ['API 中转', '多模型聚合', '工作台可用'],
    featured: true,
  },
];
