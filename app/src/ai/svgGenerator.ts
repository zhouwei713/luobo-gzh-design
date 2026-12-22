import { ossChatCompletion, resolveChatEndpoint } from './chatCompletion';
import { readPersonalAI } from '../services/personalAISettings';
import { sanitizeWechatSvg, type SanitizedWechatSvg } from '../core/wechatSvgSanitizer';

export type AiSvgAspect = 'wide' | 'banner' | 'card' | 'square';
export type AiSvgStyle = 'pixel' | 'editorial' | 'cyber' | 'handdrawn';

const ASPECT_VIEWBOX: Record<AiSvgAspect, { viewBox: string; label: string }> = {
  wide: { viewBox: '0 0 720 180', label: '超宽片头横幅（720×180，适合文首动图/行走揭幕）' },
  banner: { viewBox: '0 0 540 160', label: '横幅动图（540×160）' },
  card: { viewBox: '0 0 480 280', label: '标准互动卡（480×280）' },
  square: { viewBox: '0 0 420 340', label: '精致插画卡（420×340）' },
};

const STYLE_GUIDES: Record<AiSvgStyle, string> = {
  pixel: '【像素点阵潮酷风】人物与物体用整齐的像素块（<rect> 网格，带深色描边轮廓、头发高光、眼镜、T恤图案、运动鞋等细节）绘制；背景使用 <pattern> 点阵 LED 网格，文字搭配底部淡出倒影（scale(1,-0.55) + 渐变遮罩），色彩明快利落。',
  editorial: '【编辑部扁平插画风】参考 Notion / Apple / 现代科技杂志插画，使用柔和的 <linearGradient> 层次、精细的五官/服饰/物体分层、地面椭圆投影、光晕与微粒装饰，拒绝廉价纯色几何块。',
  cyber: '【赛博科技微光风】深邃质感卡片或微光边框，结合扫描光束、雷达脉冲环、终端代码流、渐变发光线条与锐利排版，科技感强烈但保持高对比度清晰易读。',
  handdrawn: '【温暖手绘杂志风】暖纸底色搭配圆润笔触（stroke-linecap="round"）、纸感色块、手绘星芒与箭头、轻盈弹性动效，亲切高级。',
};

const SYSTEM_PROMPT = `你是一位世界级的微信公众号动态 SVG 视觉总监与动画工程师，擅长用纯内联 SMIL SVG 做出媲美 After Effects / 精品片头的高完成度矢量动图。

【严格技术白名单（微信公众号兼容）】
1. 只输出一个完整的 <svg xmlns="http://www.w3.org/2000/svg" viewBox="...">...</svg>，不要输出任何解释文字。
2. 严禁使用 <script>、<style>、CSS @keyframes、<foreignObject>、<image>、<filter> 或任何 on* 事件属性。
3. 所有动画必须使用纯 SMIL 标签（<animate>、<animateTransform>、<set>），并大量使用 calcMode="spline" 配合顺滑的 keyTimes 与 keySplines（如 0.45 0 0.55 1、0.16 1 0.3 1）做出弹性、呼吸与节奏感。
4. 如需点击交互，请给触发按钮设简短 id，并用 begin="btn.click" 驱动。

【高精致度美术要求（绝对禁止简陋涂鸦）】
1. **禁止画火柴人、单圆头+竖线躯干或简陋占位图**！只要涉及人物/角色，必须分层精绘：
   - 头部（分层刘海/发型 + 肤色脸型 + 眼睛/眼镜 + 腮红/耳朵）、身体（T恤/外套 + 衣领/图案）、独立分组的左右手臂与左右腿（用嵌套 <g> 围绕肩/髋关节做行走摆动 animateTransform rotate，配合整体上下颠簸 bobbing），以及脚下的半透明椭圆投影！
2. **文字揭幕与场景同步编排**：
   - 当描述「小人走过背后文字依次出现」或类似揭幕效果时，必须用 <clipPath> 里的动画 <rect>（width 从 0 同步跟随小人 X 坐标拉宽）实现精准同步揭幕，而不是呆板地突然显示整句文字！
   - 鼓励给主标题加上精致的底部倒影（复制一份文字做 transform="translate(0, ...) scale(1, -0.55)" + opacity="0.18"）或用 <pattern> 制作点阵屏幕底纹。
3. **构图与细节密度**：
   - 不要强行套一个丑陋的灰边白框和居中椭圆气泡；让整个画布就是一个完整的舞台/片头画面，留白舒展，主体比例饱满（占画布高度的 55%~75%）。
   - 充分利用 <defs> 中的 <linearGradient>、<radialGradient>、<pattern>、<clipPath> 增加体积感、高光和层次。
   - 代码可以充分展开写细（建议 8~28 KB），把每一处细节和关键帧都画到位！`;

export async function generateWechatSvgWithAi(params: {
  prompt: string;
  aspect: AiSvgAspect;
  style?: AiSvgStyle;
  accentColor?: string;
  previousSvg?: string;
  signal?: AbortSignal;
}): Promise<SanitizedWechatSvg> {
  const { apiKey, baseUrl, model } = readPersonalAI();
  if (!apiKey.trim()) {
    throw new Error('请先在右上角「工作台设置」中配置个人 AI API Key 后再使用 AI 生成 SVG。');
  }

  const endpoint = resolveChatEndpoint(baseUrl);
  const resolvedModel = model.trim() || 'gpt-4o';
  const spec = ASPECT_VIEWBOX[params.aspect] || ASPECT_VIEWBOX.wide;
  const styleGuide = STYLE_GUIDES[params.style || 'pixel'];

  const userLines: string[] = [
    `目标画布：viewBox="${spec.viewBox}"（${spec.label}）`,
    `视觉风格：${styleGuide}`,
    params.accentColor ? `主色调：${params.accentColor}` : '',
  ];

  if (params.previousSvg?.trim()) {
    userLines.push(
      `以下是当前已有的 SVG 代码：\n${params.previousSvg.trim()}\n`,
      `请保留已有优点并大幅提升美术精致度，按用户的新要求修改：${params.prompt.trim()}`,
    );
  } else {
    userLines.push(`用户创意需求：${params.prompt.trim()}\n请务必画出高精致度的分层矢量细节与丝滑同步的 SMIL 动效。`);
  }

  const rawOutput = await ossChatCompletion({
    endpoint,
    apiKey: apiKey.trim(),
    model: resolvedModel,
    systemPrompt: SYSTEM_PROMPT,
    userContent: userLines.filter(Boolean).join('\n'),
    temperature: 0.72,
    signal: params.signal,
  });

  const sanitized = sanitizeWechatSvg(rawOutput);
  if (!sanitized) {
    throw new Error('AI 未返回有效的 SVG 代码，请换一种更具体的描述重试。');
  }
  return sanitized;
}
