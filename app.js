(() => {
  'use strict';

  const APP_VERSION = 'v5.6.0';
  const AUTO_SAVE_KEY = 'renjian100_autosave_v2';
  const SLOTS_KEY = 'renjian100_slots_v2';
  const HOF_KEY = 'renjian100_hof_v2';
  const THEME_KEY = 'renjian100_theme_v2';
  const MAX_SLOTS = 6;

  // =========================================================================
  // 1. 工具函数与格式化
  // =========================================================================
  const rand = (min, max) => Math.random() * (max - min) + min;
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const roundInt = (v) => Math.round(Number.isFinite(v) ? v : 0);
  const uid = () => Math.random().toString(36).slice(2, 9);

  function fmtMoney(n) {
    if (!Number.isFinite(n)) return '¥0';
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(Math.round(n));
    if (abs >= 1e8) return `${sign}¥${(abs / 1e8).toFixed(2)}亿`;
    if (abs >= 1e4) return `${sign}¥${(abs / 1e4).toFixed(abs >= 1e6 ? 1 : 2)}万`;
    return `${sign}¥${abs.toLocaleString('zh-CN')}`;
  }

  function fmtMoneyShort(n) {
    if (!Number.isFinite(n)) return '0';
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(Math.round(n));
    if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
    if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`;
    return `${sign}${abs.toLocaleString('zh-CN')}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function weightedPick(items) {
    const total = items.reduce((s, x) => s + (x.weight || 1), 0);
    let r = Math.random() * total;
    for (const item of items) {
      r -= (item.weight || 1);
      if (r <= 0) return item;
    }
    return items[items.length - 1];
  }

  // UTF-8 安全 Base64 编解码（跨设备存档码）
  function encodeSaveCode(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'RJ100:' + btoa(bin);
  }

  function decodeSaveCode(code) {
    const trimmed = String(code || '').trim();
    const raw = trimmed.startsWith('RJ100:') ? trimmed.slice(6) : trimmed;
    const bin = atob(raw);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const obj = JSON.parse(json);
    if (!obj || typeof obj.age !== 'number' || !obj.finance || !obj.stats) {
      throw new Error('存档格式校验失败');
    }
    return obj;
  }

  const QUARTERS = ['', 'Q1·春', 'Q2·夏', 'Q3·秋', 'Q4·冬'];
  const SEASON_TAG = ['', '春', '夏', '秋', '冬'];

  // =========================================================================
  // 2. 游戏核心数据体系
  // =========================================================================
  const SURNAMES = ['陈', '林', '张', '李', '王', '刘', '周', '吴', '徐', '孙', '朱', '胡', '郭', '高', '何', '宋', '陆', '沈', '程', '苏', '许', '谢'];
  const MALE_NAMES = ['宇轩', '明远', '子墨', '浩然', '博文', '建国', '志强', '景行', '一鸣', '泽宇', '启明', '思远', '承泽', '嘉豪', '俊杰', '星辰'];
  const FEMALE_NAMES = ['诗涵', '清扬', '知意', '若溪', '嘉怡', '欣妍', '思琪', '语桐', '婉清', '锦绣', '安然', '雨晴', '书瑶', '舒雅', '明月', '星月'];

  const CITY_TIERS = [
    { key: 't1', name: '一线超都', desc: '北上广深级都市，机会遍地、名校林立，但房价与内卷也拉满', livingMult: 1.55, houseMult: 2.3, salaryMult: 1.48, eduBonus: 8, weight: 14 },
    { key: 't15', name: '新一线强省会', desc: '杭蓉宁汉苏级城市，产业活跃、生活舒适，性价比极高', livingMult: 1.2, houseMult: 1.35, salaryMult: 1.2, eduBonus: 5, weight: 22 },
    { key: 't2', name: '二三线地级市', desc: '烟火气浓厚，节奏适中，买房安家压力相对可控', livingMult: 0.92, houseMult: 0.82, salaryMult: 0.95, eduBonus: 2, weight: 28 },
    { key: 't3', name: '县城小城', desc: '熟人社会，安稳踏实，想闯大世界多半要靠高考或外出打拼', livingMult: 0.72, houseMult: 0.5, salaryMult: 0.78, eduBonus: -2, weight: 22 },
    { key: 't4', name: '偏远乡镇', desc: '山清水秀但资源匮乏，每一分跃迁都要靠汗水与运气', livingMult: 0.58, houseMult: 0.35, salaryMult: 0.68, eduBonus: -5, weight: 14 }
  ];

  const FAMILY_ORIGINS = [
    {
      key: 'poor', label: '寒门农家', badge: '白手起家', weight: 18,
      fatherJobs: ['务农/建筑零工', '货车司机', '乡镇维修工', '外卖骑手', '水电安装师傅'],
      motherJobs: ['务农操持家务', '服装厂女工', '保洁/帮厨', '社区早餐摊主', '全职顾家照看老人'],
      annualIncome: [32000, 58000], familyAssets: [20000, 80000],
      supportLevel: 38, collegeAllowance: 1800, marriageAid: 30000,
      statBonus: { health: 3, intellect: 0, eq: 2, charm: -2, mood: -2 },
      desc: '家境清寒，父母省吃俭用供你读书，早早懂得生活不易。'
    },
    {
      key: 'working', label: '普通工薪', badge: '踏实温饱', weight: 30,
      fatherJobs: ['国企技术工人', '普通公司职员', '物流调度员', '公交/出租车司机', '超市店长'],
      motherJobs: ['超市会计', '工厂质检员', '社区窗口职员', '幼儿园保育员', '全职主妇', '药店店员'],
      annualIncome: [85000, 150000], familyAssets: [180000, 480000],
      supportLevel: 60, collegeAllowance: 4200, marriageAid: 150000,
      statBonus: { health: 2, intellect: 1, eq: 1, charm: 0, mood: 1 },
      desc: '最典型的中国普通家庭，虽无大富大贵，但三餐四季安稳温暖。'
    },
    {
      key: 'middle', label: '城市中产', badge: '稳健托举', weight: 24,
      fatherJobs: ['事业单位科长', '大型企业部门经理', '资深工程师', '三甲医院医生', '建筑设计师'],
      motherJobs: ['小学/中学教师', '银行柜台/客户经理', '三甲医院护士', '财务主管', '自由插画/花艺师', '全职妈妈'],
      annualIncome: [240000, 420000], familyAssets: [1200000, 3200000],
      supportLevel: 76, collegeAllowance: 7500, marriageAid: 500000,
      statBonus: { health: 2, intellect: 3, eq: 2, charm: 2, mood: 2 },
      desc: '父母体面稳重，高度重视教育投入，能为你的起跑线垫上厚砖。'
    },
    {
      key: 'scholar', label: '书香门第', badge: '学识传承', weight: 12,
      fatherJobs: ['大学教授', '研究院高级研究员', '主任医师', '出版社总编', '中学特级教师'],
      motherJobs: ['高校副教授', '资深编辑/作家', '重点校教研员', '图书管理员', '音乐/美术老师', '自由翻译'],
      annualIncome: [260000, 480000], familyAssets: [1500000, 3600000],
      supportLevel: 74, collegeAllowance: 7000, marriageAid: 450000,
      statBonus: { health: 1, intellect: 6, eq: 2, charm: 2, mood: 2 },
      desc: '满屋藏书、谈吐清雅，从小耳濡目染让你在求学路上自带光环。'
    },
    {
      key: 'merchant', label: '商贾小康', badge: '经商血脉', weight: 11,
      fatherJobs: ['民营工厂老板', '区域建材贸易商', '连锁餐饮创始人', '汽配批发老板', '物流公司创始人'],
      motherJobs: ['自家公司财务', '全职太太操持家庭', '花店/咖啡馆主理人', '外贸合伙人', '室内软装顾问'],
      annualIncome: [550000, 1200000], familyAssets: [4500000, 12000000],
      supportLevel: 82, collegeAllowance: 13000, marriageAid: 1200000,
      statBonus: { health: 2, intellect: 2, eq: 5, charm: 3, mood: 2 },
      desc: '饭桌上聊的都是现金流与生意经，家里有底气支持你折腾创业。'
    },
    {
      key: 'tycoon', label: '豪门世家', badge: 'SSR·罗马出生', weight: 5,
      fatherJobs: ['上市集团董事长', '跨国资本合伙人', '地产与实业掌舵人', '科技企业创始人'],
      motherJobs: ['全职豪门太太', '公益基金会理事', '家族办公室顾问', '独立艺术策展人', '名校校董'],
      annualIncome: [2500000, 8000000], familyAssets: [35000000, 120000000],
      supportLevel: 88, collegeAllowance: 35000, marriageAid: 5000000,
      statBonus: { health: 3, intellect: 4, eq: 5, charm: 5, mood: 3 },
      desc: '别人奋斗的终点只是你的起跑线，但家族聚光灯也伴随着更高期待。'
    }
  ];

  // 父母性格与处事风格（父亲与母亲各自完全独立随机，均等分布，不再偏向某一方强势）
  const PARENT_PERSONALITIES = [
    { key: 'gentle', name: '温和宽容', desc: '情绪稳定，很少发脾气，遇到挫折总先安慰你。', effects: { mood: 2, eq: 1, relation: 2 } },
    { key: 'open', name: '开明平等', desc: '尊重你的想法，凡事跟你商量着来，鼓励独立。', effects: { eq: 2, charm: 1, mood: 1 } },
    { key: 'optimist', name: '豁达幽默', desc: '爱开玩笑不焦虑，家里笑声多，但对成绩抓得松。', effects: { mood: 2, health: 1, studyEffort: -2 } },
    { key: 'pragmatic', name: '务实节俭', desc: '凡事讲求实际和回报，从小教你算账与攒钱。', effects: { eq: 1, intellect: 1, mood: -1 } },
    { key: 'warm_busy', name: '顾家忙碌', desc: '努力挣钱补贴家用，虽常加班陪伴少，但很疼你。', effects: { mood: -1, health: 1, relation: -1 } },
    { key: 'anxious', name: '细心操心', desc: '衣食住行盯得很紧，爱唠叨但也最担心你吃苦。', effects: { health: 1, studyEffort: 2, mood: -1 } },
    { key: 'strict', name: '严厉重规', desc: '讲规矩重纪律，犯错必须反省，抗压能力练得强。', effects: { intellect: 1, studyEffort: 3, mood: -2, relation: -1 } },
    { key: 'strong', name: '强势果断', desc: '目标感强、控制欲略重，常替你规划人生方向。', effects: { intellect: 2, eq: -1, mood: -2, relation: -2 } }
  ];

  // 家庭教养与教育方式（直接影响成长进步或受阻）
  const PARENTING_STYLES = [
    { key: 'democratic', name: '民主鼓励型', badge: '均衡成长', desc: '鼓励式沟通、尊重兴趣，心态情商稳步提升。', effects: { eq: 2, mood: 2, studyEffort: 1 } },
    { key: 'academic', name: '鸡娃卷王型', badge: '学业冲刺', desc: '补习刷题抓得紧，学业进步快但心理压力大。', effects: { intellect: 2, studyEffort: 5, mood: -2, health: -1 } },
    { key: 'free_range', name: '快乐散养型', badge: '自在舒展', desc: '不逼考分注重运动玩耍，体质好但自律略弱。', effects: { health: 2, mood: 2, studyEffort: -3 } },
    { key: 'traditional', name: '传统严管型', badge: '重规立身', desc: '重视孝道与规矩，行事稳重但自信偶受压抑。', effects: { eq: 1, studyEffort: 2, charm: -1, mood: -1 } },
    { key: 'business', name: '实战财商型', badge: '早懂人情', desc: '鼓励接触社会与理财，情商眼光突出、应试略弱。', effects: { eq: 2, charm: 1, studyEffort: -2 } },
    { key: 'spoiling', name: '溺爱护短型', badge: '安逸娇惯', desc: '怕你吃苦百依百顺，心态安逸但抗压独立性受阻。', effects: { mood: 2, charm: 1, eq: -1, health: -1, studyEffort: -2 } }
  ];

  const TALENTS = [
    { id: 'exam_king', name: '做题家基因', rarity: 'R', desc: '考试发挥稳定，学业智力成长 +25%', effects: { intellect: 4, studyMult: 1.25 } },
    { id: 'iron_body', name: '铁打体格', rarity: 'R', desc: '精力充沛，生病衰老损耗降低，长寿底子极佳', effects: { health: 5, healthDecayMult: 0.72 } },
    { id: 'social_butterfly', name: '天生社牛', rarity: 'R', desc: '职场晋升、谈生意、相亲成功率全面提升', effects: { eq: 5, charm: 2 } },
    { id: 'stock_sense', name: '盘感奇才', rarity: 'SR', desc: '对资本风向较敏感，股基胜率略微提升', effects: { intellect: 2, investLuck: 0.02 } },
    { id: 'good_looks', name: '颜值即正义', rarity: 'R', desc: '气质出众，婚恋相亲和自媒体路线自带红利', effects: { charm: 6, eq: 2 } },
    { id: 'zen_mind', name: '大心脏乐天派', rarity: 'R', desc: '泰山崩于前而色不变，抗压能力拉满', effects: { mood: 5, stressResist: 0.7 } },
    { id: 'business_nose', name: '商业嗅觉', rarity: 'SR', desc: '实体店与创业公司盈利额外 +15%', effects: { eq: 3, bizMult: 1.15 } },
    { id: 'lucky_demolition', name: '拆迁锦鲤', rarity: 'SSR', desc: '命运眷顾，大概率触发老宅拆迁大礼包', effects: { luck: 1, mood: 3 } },
    { id: 'polymath', name: '科研天才', rarity: 'SSR', desc: '高考/硕博科研与AI硬科技创业强力加成', effects: { intellect: 6, studyMult: 1.3 } },
    { id: 'frugal_master', name: '理财小能手', rarity: 'N', desc: '日常开销降低12%，存款利率小幅提高', effects: { eq: 2, livingSave: 0.88 } },
    { id: 'night_owl', name: '熬夜战神', rarity: 'N', desc: '夜间效率极高，智力+4 但初始健康-3', effects: { intellect: 4, health: -3 } },
    { id: 'family_warmth', name: '旺家福星', rarity: 'SR', desc: '家庭氛围和睦，伴侣支持与子女成长双加成', effects: { mood: 4, familyBonus: 1 } },
    { id: 'hupu_sense', name: '步行街老哥', rarity: 'R', desc: '阅贴无数防骗意识满级，相亲/理财不易踩坑', effects: { eq: 3, mood: 3 } },
    { id: 'sports_star', name: '篮球场战神', rarity: 'N', desc: '体能与青春魅力拉满，校园人气超高', effects: { health: 4, charm: 3 } },
    { id: 'golden_tongue', name: '谈判鬼才', rarity: 'SR', desc: '谈薪跳槽、融资路演与商业合作无往不利', effects: { eq: 5, intellect: 2 } },
    { id: 'old_money_luck', name: '长寿基因', rarity: 'SR', desc: '家族长寿体质，60岁后抗衰老效果显著', effects: { health: 4, mood: 2 } }
  ];

  const ECONOMY_CYCLES = {
    boom: { key: 'boom', label: '经济繁荣', icon: '🚀', stockBias: 0.045, fundBias: 0.028, houseBias: 0.024, bizBias: 1.22, rate: 0.036, news: '产业景气度飙升，消费与科技双轮驱动，资本市场交投火热。' },
    recovery: { key: 'recovery', label: '温和复苏', icon: '📈', stockBias: 0.022, fundBias: 0.015, houseBias: 0.010, bizBias: 1.08, rate: 0.030, news: '宏观政策发力，企业订单回暖，就业与投资情绪稳步修复。' },
    normal: { key: 'normal', label: '平稳运行', icon: '⚖️', stockBias: 0.008, fundBias: 0.009, houseBias: 0.005, bizBias: 1.00, rate: 0.026, news: '宏观经济平稳换挡，各行业分化明显，精选赛道方能跑赢通胀。' },
    stagflation: { key: 'stagflation', label: '通胀承压', icon: '🌡️', stockBias: -0.015, fundBias: -0.004, houseBias: 0.002, bizBias: 0.92, rate: 0.042, news: '物价与利率双高，消费趋于谨慎，现金流与高息资产更受青睐。' },
    recession: { key: 'recession', label: '周期寒冬', icon: '❄️', stockBias: -0.042, fundBias: -0.022, houseBias: -0.018, bizBias: 0.78, rate: 0.020, news: '经济步入去杠杆寒冬，大厂收缩、实体承压，但底部也孕育抄底良机。' }
  };

  const MAJORS = [
    { id: 'cs', name: '计算机与AI', desc: '高薪大厂与科技创业首选，头发和钱包的终极博弈', trackAffinity: ['tech', 'research'], salaryBonus: 1.25 },
    { id: 'fin', name: '金融与经管', desc: '投行券商与商界通吃，看重出身与人脉资源', trackAffinity: ['pro', 'gov'], salaryBonus: 1.18 },
    { id: 'med', name: '临床医学', desc: '学制长前期苦，但越老越吃香，社会地位极高', trackAffinity: ['pro', 'research'], salaryBonus: 1.15 },
    { id: 'law', name: '法学/公管', desc: '考公考编、红圈律所热门，体制内外游刃有余', trackAffinity: ['gov', 'pro'], salaryBonus: 1.12 },
    { id: 'eng', name: '电子/机械制造', desc: '大国工匠与硬核制造业，稳扎稳打越老越稳', trackAffinity: ['industry', 'tech', 'research'], salaryBonus: 1.08 },
    { id: 'hum', name: '师范/汉语言', desc: '考编教师、文秘宣传好去处，幸福感与稳定性高', trackAffinity: ['gov', 'research'], salaryBonus: 0.96 }
  ];

  const CAREER_TRACKS = {
    tech: {
      id: 'tech', name: '互联网/AI科技', icon: '💻', stability: 62, stress: 78, pensionRate: 0.55,
      desc: '起薪高、涨薪快、有期权暴击，但996伤身体且35岁后面临优化压力。',
      levels: [
        { title: '初级开发/产品', qSalary: 32000 },
        { title: '高级工程师', qSalary: 58000 },
        { title: '技术专家/组长', qSalary: 95000 },
        { title: '研发总监', qSalary: 165000 },
        { title: '资深总监/业务负责人', qSalary: 260000 },
        { title: '科技大厂VP', qSalary: 420000 }
      ]
    },
    research: {
      id: 'research', name: '高校科研/学术', icon: '🔬', stability: 85, stress: 58, pensionRate: 0.85,
      desc: '需要硕博/高智力加持，前期青椒清贫，评上教授院士后名利双收。',
      levels: [
        { title: '科研助理/博士后', qSalary: 22000 },
        { title: '大学讲师/助研', qSalary: 34000 },
        { title: '副教授/副研究员', qSalary: 56000 },
        { title: '教授/博导', qSalary: 92000 },
        { title: '国家杰青/学科带头人', qSalary: 150000 },
        { title: '首席科学家/院士', qSalary: 240000 }
      ]
    },
    gov: {
      id: 'gov', name: '体制内/国企考编', icon: '🏛️', stability: 96, stress: 32, pensionRate: 0.95,
      desc: '极其安稳、隐形福利好、相亲市场硬通货，退休金替代率全场最高！',
      levels: [
        { title: '基层科员/国企专员', qSalary: 22000 },
        { title: '副主任科员/主管', qSalary: 32000 },
        { title: '科长/部门经理', qSalary: 48000 },
        { title: '副处级/分公司副总', qSalary: 68000 },
        { title: '正处级/国企总经理', qSalary: 98000 },
        { title: '厅局级领导', qSalary: 138000 }
      ]
    },
    pro: {
      id: 'pro', name: '金融/医疗/律所精英', icon: '⚖️', stability: 76, stress: 70, pensionRate: 0.68,
      desc: '专业壁垒极高，前期熬资历，成为主任/合伙人后收入突破天际。',
      levels: [
        { title: '分析师/住院医/实习律师', qSalary: 28000 },
        { title: '高级经理/主治医师', qSalary: 55000 },
        { title: '资深顾问/副主任医师', qSalary: 98000 },
        { title: '执行董事/主任医师', qSalary: 175000 },
        { title: '高级合伙人/院长', qSalary: 290000 },
        { title: '行业泰斗/顶级合伙人', qSalary: 460000 }
      ]
    },
    industry: {
      id: 'industry', name: '实业制造/商业职员', icon: '🏭', stability: 78, stress: 48, pensionRate: 0.65,
      desc: '不挑出身门槛友好，脚踏实地从基层做起，深耕产业链也能做到高管。',
      levels: [
        { title: '基层职员/技术学徒', qSalary: 16500 },
        { title: '资深专员/高级技师', qSalary: 26000 },
        { title: '业务主管/车间主任', qSalary: 42000 },
        { title: '区域经理/副厂长', qSalary: 72000 },
        { title: '事业部总经理', qSalary: 120000 },
        { title: '集团总裁/实业高管', qSalary: 210000 }
      ]
    },
    freelance: {
      id: 'freelance', name: '全职创业/自由职业', icon: '🚀', stability: 40, stress: 60, pensionRate: 0.35,
      desc: '不为别人打工，全心经营个人副业、投资与创业公司，成王败寇由自己掌控。',
      levels: [
        { title: '独立自由人/个体户', qSalary: 14000 },
        { title: '资深独立顾问/小老板', qSalary: 28000 },
        { title: '成熟企业家', qSalary: 50000 }
      ]
    },
    media: {
      id: 'media', name: '自媒体/演艺网红', icon: '🎬', stability: 48, stress: 64, pensionRate: 0.42,
      desc: '高颜值与高魅力的超级变现赛道！从垂类博主一路干到国民顶流，上限极高。',
      levels: [
        { title: '新手短视频博主', qSalary: 18000 },
        { title: '十万粉垂类达人', qSalary: 46000 },
        { title: '百万粉头部网红/签约艺人', qSalary: 118000 },
        { title: '全网现象级顶流/品牌主理人', qSalary: 245000 },
        { title: '国民偶像/顶级MCN合伙人', qSalary: 450000 }
      ]
    },
    athlete: {
      id: 'athlete', name: '职业体育/电竞选手', icon: '🏅', stability: 52, stress: 72, pensionRate: 0.58,
      desc: '靠体能、身高或天赋反应吃饭的热血赛道！巅峰期收入丰厚，32岁后可顺滑转型名帅/解说。',
      levels: [
        { title: '青训/二队替补选手', qSalary: 22000 },
        { title: '职业联赛主力首发', qSalary: 54000 },
        { title: '全明星核心/国家队成员', qSalary: 125000 },
        { title: '世界冠军/顶级顶薪巨星', qSalary: 260000 },
        { title: '传奇名宿/金牌主教练', qSalary: 185000 }
      ]
    }
  };

  const RJ = window.RJ_DATA || {};
  const FUND_CATEGORIES = RJ.FUND_CATEGORIES || [];
  const FUND_CATALOG = RJ.FUND_CATALOG || [];
  const STOCK_CATEGORIES = RJ.STOCK_CATEGORIES || [];
  const STOCK_CATALOG = RJ.STOCK_CATALOG || [];
  const MARKET_INTEL_TEMPLATES = RJ.MARKET_INTEL_TEMPLATES || [];
  const ENTITY_CATEGORIES = RJ.ENTITY_CATEGORIES || [];
  const ENTITY_CATALOG = RJ.ENTITY_CATALOG || [];
  const STARTUP_CATEGORIES = RJ.STARTUP_CATEGORIES || [];
  const STARTUP_CATALOG = RJ.STARTUP_CATALOG || [];
  const STAGE_TITLES = RJ.STAGE_TITLES || {};
  const STAGE_CHOICE_POOLS = RJ.STAGE_CHOICE_POOLS || {};
  const EXTRA_INCIDENTS = RJ.EXTRA_INCIDENTS || {};
  const DAILY_CATEGORIES = RJ.DAILY_CATEGORIES || [];
  const DAILY_ACTIVITIES = RJ.DAILY_ACTIVITIES || [];
  const SCRATCH_CARDS = RJ.SCRATCH_CARDS || [];
  const SPORTS_MATCH_POOL = RJ.SPORTS_MATCH_POOL || [];

  const HOUSE_CATALOG = [
    { id: 'studio', name: '市区老破小一居室', basePrice: 680000, rentRate: 0.0055, schoolBonus: 2, moodBonus: 2, charmBonus: 2, desc: '45㎡温馨上车盘，告别房东涨租，人生第一个属于自己的家。' },
    { id: 'metro2', name: '地铁精装两居室', basePrice: 1450000, rentRate: 0.0052, schoolBonus: 6, moodBonus: 4, charmBonus: 5, desc: '88㎡南北通透，婚房标准配置，通勤买菜都很顺手。' },
    { id: 'school3', name: '顶级学区三居室', basePrice: 2900000, rentRate: 0.0048, schoolBonus: 18, moodBonus: 5, charmBonus: 7, desc: '115㎡名校双学区！直接大幅提升子女升入重点名校概率。' },
    { id: 'cbd_flat', name: '江景CBD大平层', basePrice: 6200000, rentRate: 0.0044, schoolBonus: 14, moodBonus: 9, charmBonus: 12, desc: '210㎡全景落地窗，推开窗就是城市天际线。' },
    { id: 'villa', name: '传世独栋花园庄园', basePrice: 16800000, rentRate: 0.0038, schoolBonus: 16, moodBonus: 14, charmBonus: 18, desc: '带私人院落与地下车库的顶豪藏品，家族身份象征。' }
  ];

  const CAR_CATALOG = [
    { id: 'ebike', name: '雅迪级小电驴', price: 3800, upkeep: 120, charm: 0, eq: 0, mood: 1, desc: '不堵车不限号，风吹过头发，自由无价。' },
    { id: 'compact', name: '国产家用代步车', price: 118000, upkeep: 2600, charm: 3, eq: 2, mood: 3, desc: '省油耐造空间大，遮风挡雨接娃上班的贴心伙伴。' },
    { id: 'nev_suv', name: '热门智能新能源SUV', price: 288000, upkeep: 3800, charm: 6, eq: 4, mood: 5, desc: '彩电冰箱大沙发+智驾拉满，全家自驾游体验极佳。' },
    { id: 'bba', name: '德系BBA行政豪车', price: 560000, upkeep: 8500, charm: 11, eq: 8, mood: 7, desc: '商务谈判与相亲市场的硬通货，停在小区门口倍儿有面。' },
    { id: 'supercar', name: '顶级超跑/劳斯座驾', price: 3200000, upkeep: 42000, charm: 20, eq: 14, mood: 12, desc: '声浪响彻半条街，财力与品味的终极宣言。' }
  ];

  const LIFESTYLE_ITEMS = [
    { id: 'checkup', name: '高端全面深度体检', price: 6800, desc: '筛查隐疾调理亚健康，健康 +8，心态 +3（可重复购）', repeatable: true, apply: (s) => { s.stats.health = clamp(s.stats.health + 8, 0, 100); s.stats.mood = clamp(s.stats.mood + 3, 0, 100); } },
    { id: 'trainer', name: '私人健身与营养顾问', price: 22000, desc: '体能雕塑抗衰老，健康 +10，魅力 +6，心态 +5', repeatable: true, apply: (s) => { s.stats.health = clamp(s.stats.health + 10, 0, 100); s.stats.charm = clamp(s.stats.charm + 6, 0, 100); s.stats.mood = clamp(s.stats.mood + 5, 0, 100); } },
    { id: 'travel', name: '豪华环球深度度假', price: 58000, desc: '去冰岛看极光或瑞士滑雪，心态 +16，伴侣好感 +10', repeatable: true, apply: (s) => { s.stats.mood = clamp(s.stats.mood + 16, 0, 100); s.stats.health = clamp(s.stats.health + 3, 0, 100); s.flags.travelCount = (s.flags.travelCount || 0) + 1; if (s.romance.partner) s.romance.partner.affection = clamp(s.romance.partner.affection + 10, 0, 100); } },
    { id: 'watch', name: '瑞士机械名表/高定珠宝', price: 165000, desc: '社交圈层入场券，魅力 +10，情商 +6（永久收藏）', repeatable: false, apply: (s) => { s.stats.charm = clamp(s.stats.charm + 10, 0, 100); s.stats.eq = clamp(s.stats.eq + 6, 0, 100); } },
    { id: 'mba', name: '顶级商学院EMBA总裁班', price: 480000, desc: '结识商界大佬与投资人，情商 +14，智力 +8，创业估值加成', repeatable: false, apply: (s) => { s.stats.eq = clamp(s.stats.eq + 14, 0, 100); s.stats.intellect = clamp(s.stats.intellect + 8, 0, 100); } },
    { id: 'elder_vip', name: '顶级生态康养养老社区VIP', price: 1200000, desc: '三甲绿通+专属医护管家，60岁后大幅减缓衰老、安享长寿！', repeatable: false, apply: (s) => { s.stats.health = clamp(s.stats.health + 12, 0, 100); s.stats.mood = clamp(s.stats.mood + 10, 0, 100); } }
  ];

  const PARTNER_PERSONALITIES = [
    { key: 'gentle', name: '温柔体贴', supportBonus: 16, moodPerQ: 2.5, conflictChance: 0.04, desc: '情绪价值拉满，你累了总有一盏灯一碗热汤等着你。' },
    { key: 'wise', name: '独立清醒', supportBonus: 14, moodPerQ: 1.5, conflictChance: 0.06, desc: '有主见有事业心，遇事能和你并肩分析利弊，绝不拖后腿。' },
    { key: 'frugal', name: '精打细算', supportBonus: 10, moodPerQ: 1.0, conflictChance: 0.08, desc: '管账一把好手，家庭生活开销自动节省，极少冲动消费。' },
    { key: 'lively', name: '开朗社牛', supportBonus: 12, moodPerQ: 2.2, conflictChance: 0.07, desc: '自带阳光气场，帮你拓展人脉圈子，家里每天笑声不断。' },
    { key: 'ambitious', name: '野心拼搏', supportBonus: 15, moodPerQ: 0.4, conflictChance: 0.12, desc: '夫妻携手搞钱冲锋，收入成长快，偶尔因太卷忽略陪伴。' },
    { key: 'romantic', name: '浪漫文艺', supportBonus: 6, moodPerQ: 2.0, conflictChance: 0.10, desc: '重视仪式感与精神共鸣，花销稍高但生活充满诗意。' },
    { key: 'chill', name: '佛系随和', supportBonus: 8, moodPerQ: 1.8, conflictChance: 0.03, desc: '不争不抢知足常乐，吵架概率极低，适合细水长流的日子。' },
    { key: 'strong', name: '敏感强势', supportBonus: -10, moodPerQ: -0.8, conflictChance: 0.20, desc: '控制欲与占有欲较强，容易为鸡毛蒜皮起争执，需用心磨合。' }
  ];

  const PARTNER_FAMILY_TIERS = [
    { key: 'poor', label: '农村/困难家庭', weight: 18, aid: -15000, supportMod: -4, desc: '原生家庭经济拮据，逢年过节或遇事可能需要你们多帮衬。' },
    { key: 'working', label: '普通工薪家庭', weight: 34, aid: 60000, supportMod: 4, desc: '通情达理的普通人家，父母有退休金，能帮搭把手带娃。' },
    { key: 'welloff', label: '城市小康中产', weight: 28, aid: 280000, supportMod: 8, desc: '家境宽裕无养老负担，买房带娃都能给出可观支持。' },
    { key: 'rich', label: '富裕商界家庭', weight: 14, aid: 950000, supportMod: 10, desc: '家里自有房产与生意，婚后嫁妆/彩礼及人脉助力明显。' },
    { key: 'elite', label: '顶级豪门背景', weight: 6, aid: 3200000, supportMod: 6, desc: '实力雄厚，能让你少奋斗二十年，但门槛与门第眼光极高。' }
  ];

  const ACHIEVEMENTS = [
    { id: 'top_uni', name: '清北折桂', icon: '🎓', desc: '高考考入清北C9顶级名校' },
    { id: 'phd_done', name: '学术博士', icon: '🔬', desc: '顺利获得博士学位' },
    { id: 'gov_leader', name: '体制中坚', icon: '🏛️', desc: '在体制内晋升至处级或以上' },
    { id: 'millionaire', name: '百万身家', icon: '💰', desc: '个人总净资产突破100万元' },
    { id: 'ten_million', name: '千万富翁', icon: '💎', desc: '个人总净资产突破1,000万元' },
    { id: 'billionaire', name: '亿万传奇', icon: '👑', desc: '个人总净资产突破1亿元' },
    { id: 'ipo_king', name: '敲钟上市', icon: '🔔', desc: '亲手创办的公司成功IPO上市' },
    { id: 'entity_boss', name: '实业大亨', icon: '🏪', desc: '同时拥有3处以上盈利实体产业' },
    { id: 'school_house', name: '学区房赢家', icon: '🏫', desc: '购入顶级学区三居室' },
    { id: 'villa_owner', name: '庄园主人', icon: '🏰', desc: '拥有传世独栋花园庄园' },
    { id: 'supercar_owner', name: '超跑车主', icon: '🏎️', desc: '全款喜提顶级超跑座驾' },
    { id: 'stock_god', name: '股海弄潮儿', icon: '📈', desc: '股基累计已实现盈利超50万' },
    { id: 'golden_marriage', name: '金婚相伴', icon: '💍', desc: '与配偶携手相伴满30年' },
    { id: 'boy_and_girl', name: '儿女双全', icon: '👨‍👩‍👧‍👦', desc: '同时拥有儿子和女儿' },
    { id: 'proud_parent', name: '望子成龙', icon: '🌟', desc: '培养出考入985/清北的优秀子女' },
    { id: 'grandparent', name: '含饴弄孙', icon: '👴', desc: '迎来家族第三代（孙辈）' },
    { id: 'retired_peace', name: '光荣退休', icon: '🌅', desc: '顺利奋斗至退休并领上养老金' },
    { id: 'centenarian', name: '百岁人瑞', icon: '🎂', desc: '健康走完0-100岁完整人生' },
    { id: 'underdog', name: '寒门贵子', icon: '🔥', desc: '寒门农家出生实现千万身家逆袭' },
    { id: 'top_exec', name: '登峰造极', icon: '🏆', desc: '在职场/科研/体制升至最高职级' },
    { id: 'anti_scam', name: '人间清醒', icon: '🛡️', desc: '识破晚年保健品/熟人画饼骗局' },
    { id: 'world_traveler', name: '环游世界', icon: '✈️', desc: '累计完成3次以上环球深度度假' },
    { id: 'second_chance', name: '逆风翻盘', icon: '⚡', desc: '高四复读后成功考入一本以上名校' },
    { id: 'perfect_life', name: '步行街满分', icon: '💯', desc: '人生终局获得9.5分以上极高评价' },
    { id: 'lottery_jackpot', name: '天选彩神', icon: '🎰', desc: '购买彩票喜中百万级以上改变命运大奖' },
    { id: 'fitness_god', name: '逆龄健神', icon: '💪', desc: '体能突破85且保持匀称健美身材' },
    { id: 'looks_peak', name: '绝世神颜', icon: '✨', desc: '个人颜值突破92惊艳全场' },
    { id: 'media_star', name: '顶流巨星', icon: '🎬', desc: '在自媒体/演艺赛道成为现象级顶流' },
    { id: 'city_mover', name: '跨城逐梦', icon: '🚄', desc: '人生中完成跨城市迁居改写命运轨迹' },
    { id: 'chef_master', name: '中华小当家', icon: '🍳', desc: '自己动手下厨累计8次以上厨艺登峰' },
    { id: 'fishing_king', name: '永不空军', icon: '🎣', desc: '钓鱼拉上稀世传奇巨物震撼钓友圈' }
  ];

  // =========================================================================
  // 3. 全局状态、主题与开局草稿（支持随机 & 自由定制模式）
  // =========================================================================
  let state = null;
  let draftBirth = null;
  let birthMode = 'random'; // 'random' | 'custom'
  let rerollCount = 0;

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    if (!saved) {
      saved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', saved);
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    requestAnimationFrame(drawCharts);
    render();
  }

  function randomFullName(gender) {
    return pick(SURNAMES) + pick(gender === '男' ? MALE_NAMES : FEMALE_NAMES);
  }

  function buildDraftFromConfig(cfg) {
    const gender = cfg.gender || pick(['男', '女']);
    const name = (cfg.name && cfg.name.trim()) ? cfg.name.trim().slice(0, 10) : randomFullName(gender);
    const city = CITY_TIERS.find(c => c.key === cfg.cityKey) || weightedPick(CITY_TIERS);
    const originPool = cfg.originKey
      ? FAMILY_ORIGINS
      : FAMILY_ORIGINS.filter(o => {
          if (city.key === 't4') return o.key !== 'tycoon' && o.key !== 'merchant';
          if (city.key === 't3') return o.key !== 'tycoon';
          return true;
        });
    const origin = FAMILY_ORIGINS.find(o => o.key === cfg.originKey) || weightedPick(originPool);
    const fatherJob = pick(origin.fatherJobs);
    const motherJob = pick(origin.motherJobs);
    const familyAnnualIncome = roundInt(rand(origin.annualIncome[0], origin.annualIncome[1]) * (0.85 + city.salaryMult * 0.2));
    const motherHomemaker = /全职/.test(motherJob);
    const fatherShare = motherHomemaker ? rand(0.76, 0.92) : rand(0.32, 0.68);
    const fatherAnnualIncome = roundInt(familyAnnualIncome * fatherShare);
    const motherAnnualIncome = Math.max(0, familyAnnualIncome - fatherAnnualIncome);
    const familyAssets = roundInt(rand(origin.familyAssets[0], origin.familyAssets[1]) * (0.75 + city.houseMult * 0.25));

    let talents = [];
    if (Array.isArray(cfg.talentIds) && cfg.talentIds.length > 0) {
      talents = cfg.talentIds.map(id => TALENTS.find(t => t.id === id)).filter(Boolean).slice(0, 2);
    }
    if (talents.length < 2) {
      const pool = TALENTS.filter(t => !talents.some(x => x.id === t.id));
      while (talents.length < 2 && pool.length) {
        const idx = randInt(0, pool.length - 1);
        talents.push(pool.splice(idx, 1)[0]);
      }
    }

    let baseStats;
    if (cfg.customStats) {
      baseStats = { energy: 75, ...cfg.customStats };
    } else {
      baseStats = {
        health: clamp(randInt(40, 58) + origin.statBonus.health, 28, 68),
        intellect: clamp(randInt(22, 42) + origin.statBonus.intellect, 20, 54),
        eq: clamp(randInt(20, 40) + origin.statBonus.eq, 20, 52),
        charm: clamp(randInt(22, 42) + origin.statBonus.charm, 20, 54),
        mood: clamp(randInt(44, 62) + origin.statBonus.mood, 32, 68),
        energy: clamp(randInt(66, 82) + Math.round((origin.statBonus.health || 0) * 0.5), 55, 88)
      };
      for (const t of talents) {
        if (t.effects.health) baseStats.health = clamp(baseStats.health + t.effects.health, 24, 72);
        if (t.effects.intellect) baseStats.intellect = clamp(baseStats.intellect + t.effects.intellect, 18, 60);
        if (t.effects.eq) baseStats.eq = clamp(baseStats.eq + t.effects.eq, 18, 58);
        if (t.effects.charm) baseStats.charm = clamp(baseStats.charm + t.effects.charm, 18, 60);
        if (t.effects.mood) baseStats.mood = clamp(baseStats.mood + t.effects.mood, 28, 72);
      }
    }

    const adultHeightPot = cfg.adultHeightPot || (gender === '男' ? randInt(167, 190) : randInt(155, 176));
    const baseLooks = cfg.baseLooks || clamp(roundInt(baseStats.charm * 0.45 + randInt(18, 34) + (origin.key === 'tycoon' ? 3 : 0)), 32, 66);
    const fatherTrait = pick(PARENT_PERSONALITIES);
    const motherTrait = pick(PARENT_PERSONALITIES);
    const parentingStyle = pick(PARENTING_STYLES);

    return {
      name, gender, birthYear: cfg.birthYear || randInt(1996, 2004),
      city, origin, fatherJob, motherJob, fatherTrait, motherTrait, parentingStyle,
      familyAnnualIncome, fatherAnnualIncome, motherAnnualIncome, familyAssets,
      talents, stats: baseStats, adultHeightPot, baseLooks
    };
  }

  function generateDraftBirth(customName, customGender) {
    return buildDraftFromConfig({ name: customName, gender: customGender });
  }

  function createGameFromDraft(draft) {
    const funds = FUND_CATALOG.map(f => ({
      ...f, shares: 0, avgCost: f.nav,
      history: [+(f.nav * 0.96).toFixed(3), +(f.nav * 0.98).toFixed(3), +(f.nav * 0.99).toFixed(3), f.nav],
      lastChange: 0
    }));
    const stocks = STOCK_CATALOG.map(st => ({
      ...st, shares: 0, avgCost: st.price,
      history: [+(st.price * 0.94).toFixed(2), +(st.price * 0.97).toFixed(2), +(st.price * 0.99).toFixed(2), st.price],
      lastChange: 0
    }));

    const initLooks = draft.baseLooks || clamp(roundInt(draft.stats.charm * 0.45 + randInt(18, 34)), 32, 66);
    const s = {
      version: APP_VERSION,
      phase: 'playing',
      tab: 'main',
      financeSubTab: 'bank',
      shopSubTab: 'daily',
      age: 0,
      quarter: 1,
      birthYear: draft.birthYear,
      economy: 'normal',
      economyQuartersLeft: randInt(6, 12),
      macroNews: ECONOMY_CYCLES.normal.news,

      name: draft.name,
      gender: draft.gender,
      city: draft.city,
      body: {
        height: 50.5,
        adultHeightPot: draft.adultHeightPot || (draft.gender === '男' ? randInt(167, 190) : randInt(155, 176)),
        weight: 3.4,
        baseLooks: initLooks,
        looks: initLooks,
        peakLooks: initLooks,
        peakHeight: 50.5,
        fitScore: clamp(roundInt(draft.stats.health * 0.56 + randInt(-3, 3)), 20, 46),
        styleBonus: 0
      },
      origin: {
        ...draft.origin,
        fatherJob: draft.fatherJob,
        motherJob: draft.motherJob,
        annualIncome: draft.familyAnnualIncome,
        fatherAnnualIncome: draft.fatherAnnualIncome || roundInt(draft.familyAnnualIncome * 0.5),
        motherAnnualIncome: draft.motherAnnualIncome || roundInt(draft.familyAnnualIncome * 0.5),
        familyAssets: draft.familyAssets
      },
      talents: draft.talents,
      stats: { ...draft.stats },
      creditScore: 680,

      parents: {
        fatherAlive: true,
        motherAlive: true,
        fatherAge: randInt(25, 34),
        motherAge: randInt(23, 32),
        fatherTrait: draft.fatherTrait || pick(PARENT_PERSONALITIES),
        motherTrait: draft.motherTrait || pick(PARENT_PERSONALITIES),
        parentingStyle: draft.parentingStyle || pick(PARENTING_STYLES),
        relation: clamp(72 + Math.round((draft.origin.supportLevel - 50) * 0.3), 55, 95),
        health: randInt(78, 92),
        assetReveal: 0,
        assetsHandedOver: false,
        inherited: false
      },

      stage: 'infant',
      education: {
        level: '未入学',
        schoolTier: 'none',
        schoolName: '家中成长',
        major: null,
        majorId: null,
        studyEffort: randInt(38, 50),
        gaokaoScore: null,
        gaokaoScoreAge: null,
        hasDegree: false,
        degreeRank: 0
      },
      career: {
        hasJob: false,
        trackId: null,
        trackName: '暂无工作',
        title: '成长中',
        level: 0,
        quarterlySalary: 0,
        performance: 50,
        yearsWorked: 0,
        socialQuarters: 0,
        isRetired: false,
        quarterlyPension: 0
      },

      finance: {
        cash: 0,
        demandDeposit: 0,
        termDeposits: [],
        loans: [],
        funds,
        stocks,
        entities: [],
        ventures: [],
        realizedInvestProfit: 0,
        housePriceIndex: 1.0,
        lastQuarterCashflow: { income: 0, expense: 0, investDelta: 0, detail: [] }
      },

      assets: { houses: [], cars: [], purchasedItems: [] },

      romance: {
        status: 'single',
        partner: null,
        candidates: [],
        datingQuarters: 0,
        marriedQuarters: 0,
        exCount: 0
      },

      children: [],

      flags: {
        demolitionTriggered: false,
        retireOffered: false,
        gaokaoDone: false,
        graduatedCollege: false,
        repeatedGaokao: false,
        uniGradAge: 22,
        gradEndAge: 25,
        phdEndAge: 28,
        travelCount: 0,
        lastYearReport: null,
        lastQuarterFeedback: null,
        yearAccum: null,
        peakNetWorth: 0,
        deathReason: ''
      },

      currentEvent: null,
      logs: [],
      yearlyHistory: [],
      achievements: []
    };

    ensureV22State(s);
    s.flags.peakNetWorth = calcNetWorth(s);
    s.flags.yearAccum = createYearLedger(s);
    addLog(s, '出生', `降生于${s.city.name}·${s.origin.label}`,
      `公元${s.birthYear}年春，你在${s.city.name}的一声啼哭中来到人间。父亲是${s.origin.fatherJob}，母亲是${s.origin.motherJob}（具体家底父母暂未透露，成长后可凭学识洞察或向父母打听）。天生拥有「${s.talents.map(t => t.name).join('」「')}」，婴幼儿期开销全由父母承担，3岁入幼儿园起将陆续获得零花钱！`);
    recordYearSnapshot(s);
    s.currentEvent = buildQuarterEvent(s);
    autoSave(s);
    return s;
  }

  // =========================================================================
  // 4. 财务核算与成就系统
  // =========================================================================
  const hasTalent = (s, id) => s.talents.some(t => t.id === id);
  const hasItem = (s, id) => s.assets.purchasedItems.includes(id);
  const getStockValue = (s) => s.finance.stocks.reduce((sum, st) => sum + st.shares * st.price, 0);
  const getFundValue = (s) => s.finance.funds.reduce((sum, f) => sum + f.shares * f.nav, 0);
  const getDepositValue = (s) => s.finance.demandDeposit + s.finance.termDeposits.reduce((sum, d) => sum + d.principal, 0);
  const getEntityValue = (s) => s.finance.entities.reduce((sum, e) => sum + e.marketValue, 0);
  const getVentureValue = (s) => s.finance.ventures.reduce((sum, v) => sum + v.valuation * (v.equity / 100), 0);
  const getHouseValue = (s) => s.assets.houses.reduce((sum, h) => sum + h.currentValue, 0);
  const getCarValue = (s) => s.assets.cars.reduce((sum, c) => sum + c.currentValue, 0);
  const getTotalDebt = (s) => s.finance.loans.reduce((sum, l) => sum + l.remaining, 0);

  function calcNetWorth(s) {
    return roundInt(
      s.finance.cash + getDepositValue(s) + getFundValue(s) + getStockValue(s) +
      getEntityValue(s) + getVentureValue(s) + getHouseValue(s) + getCarValue(s) - getTotalDebt(s)
    );
  }

  const getHousePrice = (s, tpl) => roundInt(tpl.basePrice * s.city.houseMult * s.finance.housePriceIndex);
  const getSchoolHouseBonus = (s) => s.assets.houses.length ? Math.max(...s.assets.houses.map(h => h.schoolBonus || 0)) : 0;

  function getLifeStageLabel(s) {
    if (s.career.isRetired) return '退休养老';
    if (s.age < 3) return '婴幼儿期';
    if (s.age < 6) return '幼儿园';
    if (s.age < 12) return '小学';
    if (s.age < 15) return '初中';
    if (s.age < 18 || (s.stage === 'high' && !s.flags.gaokaoDone)) return s.education.schoolTier === 'vocational' ? '职高中专' : '高中';
    if (s.stage === 'university') return '大学';
    if (s.stage === 'grad') return '硕士';
    if (s.stage === 'phd') return '博士';
    return s.career.hasJob ? s.career.trackName : '社会打拼';
  }

  const MAJOR_LOG_TAGS = new Set([
    '出生', '里程碑', '置业买房', '房产出售', '房产大事', '喜提爱车', '车产大事',
    '脱单啦', '步入婚姻', '离婚', '伴侣大事', '喜得贵子', '双胞胎', '子女升学',
    '子女高考', '子女就业', '家有喜事', '含饴弄孙', '代际托举', '生离死别', '继承',
    '职场晋升', '职场大事', '职业转轨', '退休', '实体投资', '创业', '创业启航', '创业大事',
    '融资捷报', '敲钟上市', '并购退出', '天降横财', '幸运大奖', '命运拐点', '跨城迁居',
    '海外留学', '爆红出圈', '家庭巨变', '突发意外', '意外事故',
    '意外奇遇', '危机考验', '财务预警', '成就'
  ]);

  function isMajorLog(log) {
    return Boolean(log && MAJOR_LOG_TAGS.has(log.tag));
  }

  function addLog(s, tag, title, text, deltas = '') {
    s.logs.unshift({ id: uid(), age: s.age, quarter: s.quarter, year: s.birthYear + s.age, tag, title, text, deltas });
    if (s.logs.length > 480) {
      for (let i = s.logs.length - 1; i >= 0 && s.logs.length > 480; i--) {
        if (!isMajorLog(s.logs[i])) s.logs.splice(i, 1);
      }
      if (s.logs.length > 480) s.logs.length = 480;
    }
  }

  function unlockAch(s, id) {
    if (s.achievements.includes(id)) return;
    const item = ACHIEVEMENTS.find(a => a.id === id);
    if (!item) return;
    s.achievements.push(id);
    showToast(`🏆 解锁成就：${item.name}`, 'success');
    addLog(s, '成就', `解锁里程碑「${item.name}」`, item.desc);
  }

  function checkAchievements(s) {
    const nw = calcNetWorth(s);
    if (nw > s.flags.peakNetWorth) s.flags.peakNetWorth = nw;
    if (nw >= 1e6) unlockAch(s, 'millionaire');
    if (nw >= 1e7) {
      unlockAch(s, 'ten_million');
      if (s.origin.key === 'poor') unlockAch(s, 'underdog');
    }
    if (nw >= 1e8) unlockAch(s, 'billionaire');
    if (s.education.degreeRank >= 8) unlockAch(s, 'top_uni');
    if (s.education.degreeRank >= 10) unlockAch(s, 'phd_done');
    if (s.career.trackId === 'gov' && s.career.level >= 3) unlockAch(s, 'gov_leader');
    if (s.career.trackId === 'media' && s.career.level >= 3) unlockAch(s, 'media_star');
    if (s.finance.entities.length >= 3) unlockAch(s, 'entity_boss');
    if (s.assets.houses.some(h => h.templateId === 'school3')) unlockAch(s, 'school_house');
    if (s.assets.houses.some(h => h.templateId === 'villa')) unlockAch(s, 'villa_owner');
    if (s.assets.cars.some(c => c.templateId === 'supercar')) unlockAch(s, 'supercar_owner');
    if (s.finance.realizedInvestProfit >= 500000) unlockAch(s, 'stock_god');
    if (s.romance.marriedQuarters >= 120) unlockAch(s, 'golden_marriage');
    if (s.children.some(c => c.gender === '男') && s.children.some(c => c.gender === '女')) unlockAch(s, 'boy_and_girl');
    if (s.children.some(c => c.eduLevel && (c.eduLevel.includes('985') || c.eduLevel.includes('清北')))) unlockAch(s, 'proud_parent');
    if (s.children.some(c => c.hasGrandchild)) unlockAch(s, 'grandparent');
    if (s.career.isRetired) unlockAch(s, 'retired_peace');
    if (s.age >= 100) unlockAch(s, 'centenarian');
    if ((s.flags.travelCount || 0) >= 3) unlockAch(s, 'world_traveler');
    if (s.flags.cityMoved) unlockAch(s, 'city_mover');
    if (s.lottery && s.lottery.bestWin >= 1000000) unlockAch(s, 'lottery_jackpot');
    if (s.body) {
      if (s.body.looks >= 92) unlockAch(s, 'looks_peak');
      const sh = getBodyShape(s);
      if (s.body.fitScore >= 85 && (sh.key === 'fit' || sh.key === 'normal')) unlockAch(s, 'fitness_god');
    }
    if (s.daily) {
      if ((s.daily.cookingLv || 0) >= 8) unlockAch(s, 'chef_master');
      if ((s.daily.fishingBigCatch || 0) >= 1) unlockAch(s, 'fishing_king');
    }
    if (s.career.hasJob && s.career.trackId && s.career.trackId !== 'freelance') {
      const tr = CAREER_TRACKS[s.career.trackId];
      if (tr && s.career.level >= tr.levels.length - 1) unlockAch(s, 'top_exec');
    }
  }

  const STAT_CAPS = { health: 92, intellect: 92, eq: 90, charm: 90, mood: 96, energy: 95 };

  function getStatGrowthFactor(k, cur) {
    if (k === 'health') {
      if (cur < 62) return 0.95;
      if (cur < 75) return 0.62;
      if (cur < 84) return 0.34;
      return 0.14;
    }
    if (cur < 40) return 0.50;
    if (cur < 55) return 0.34;
    if (cur < 68) return 0.21;
    if (cur < 76) return 0.12;
    if (cur < 84) return 0.06;
    return 0.03;
  }

  function applyStatDelta(s, changes) {
    const parts = [];
    let hadPositiveCap = false;
    const labels = { health: '健康', intellect: '智力', eq: '情商', charm: '魅力', mood: '心态', energy: '精力' };
    for (const [k, v] of Object.entries(changes || {})) {
      if (!v) continue;
      if (typeof s.stats[k] !== 'number') s.stats[k] = k === 'energy' ? 75 : 50;
      const cap = STAT_CAPS[k] || 92;
      let delta = v;
      if (k === 'intellect' && delta > 0) {
        const mult = s.talents.reduce((m, t) => m * (t.effects.studyMult || 1), 1);
        delta = delta * mult;
      }
      if (delta > 0 && k !== 'mood' && k !== 'energy') {
        if (s.stats[k] >= cap) { hadPositiveCap = true; continue; }
        const raw = delta * getStatGrowthFactor(k, s.stats[k]);
        const base = Math.floor(raw);
        delta = base + (Math.random() < (raw - base) ? 1 : 0);
        if (delta === 0) {
          hadPositiveCap = true;
          continue;
        }
      } else {
        delta = Math.round(delta);
      }
      if (k === 'mood' && delta < 0 && hasTalent(s, 'zen_mind')) delta = Math.round(delta * 0.7);
      if (k === 'health' && delta < 0 && hasTalent(s, 'iron_body')) delta = Math.round(delta * 0.72);
      if (!delta) continue;
      s.stats[k] = clamp(roundInt(s.stats[k] + delta), 0, cap);
      parts.push(`${labels[k]}${delta > 0 ? '+' : ''}${delta}`);
    }
    if (!parts.length && hadPositiveCap) return '已近个人天赋瓶颈';
    return parts.join(' · ');
  }

  // =========================================================================
  // 5. 季度市场演化、收支结算与家庭/子女成长
  // =========================================================================
  function advanceEconomy(s) {
    s.economyQuartersLeft -= 1;
    if (s.economyQuartersLeft <= 0) {
      const transitions = {
        boom: [{ k: 'boom', weight: 25 }, { k: 'normal', weight: 40 }, { k: 'stagflation', weight: 25 }, { k: 'recession', weight: 10 }],
        recovery: [{ k: 'boom', weight: 38 }, { k: 'normal', weight: 42 }, { k: 'recovery', weight: 20 }],
        normal: [{ k: 'recovery', weight: 28 }, { k: 'boom', weight: 20 }, { k: 'normal', weight: 24 }, { k: 'stagflation', weight: 16 }, { k: 'recession', weight: 12 }],
        stagflation: [{ k: 'recession', weight: 42 }, { k: 'normal', weight: 38 }, { k: 'recovery', weight: 20 }],
        recession: [{ k: 'recovery', weight: 52 }, { k: 'recession', weight: 28 }, { k: 'normal', weight: 20 }]
      };
      const next = weightedPick(transitions[s.economy] || transitions.normal).k;
      s.economy = next;
      s.economyQuartersLeft = randInt(5, 11);
      s.macroNews = ECONOMY_CYCLES[next].news;
      addLog(s, '宏观', `经济切换：进入「${ECONOMY_CYCLES[next].label}」`, s.macroNews);
    }
  }

  function generateDailyIntel(s) {
    if (!MARKET_INTEL_TEMPLATES.length) return [];
    const cyc = s.economy || 'normal';
    const day = (s.finance && s.finance.marketDay) || 1;
    const stockTpls = MARKET_INTEL_TEMPLATES.filter(t => t.targetType === 'stock').slice().sort(() => Math.random() - 0.5);
    const fundTpls = MARKET_INTEL_TEMPLATES.filter(t => t.targetType === 'fund').slice().sort(() => Math.random() - 0.5);

    const chosen = [];
    const usedTargets = new Set();
    for (const ft of fundTpls) {
      if (chosen.length >= 1) break;
      chosen.push(ft);
      usedTargets.add('fund:' + ft.targetId);
    }
    for (const st of stockTpls) {
      if (chosen.length >= 4) break;
      if (usedTargets.has('stock:' + st.targetId)) continue;
      chosen.push(st);
      usedTargets.add('stock:' + st.targetId);
    }

    return chosen.map(tpl => {
      const target = tpl.targetType === 'fund'
        ? (s.finance.funds || []).find(f => f.id === tpl.targetId)
        : (s.finance.stocks || []).find(x => x.id === tpl.targetId);
      let tp = tpl.truthProb;
      if (cyc === 'boom' && tpl.dir === 'bull') tp = clamp(tp + 0.08, 0.25, 0.85);
      if (cyc === 'recession' && tpl.dir === 'bear') tp = clamp(tp + 0.08, 0.25, 0.85);
      if (cyc === 'recession' && tpl.dir === 'bull') tp = clamp(tp - 0.08, 0.22, 0.82);
      const isTrue = Math.random() < tp;
      return {
        id: uid(),
        day,
        targetType: tpl.targetType,
        targetId: tpl.targetId,
        targetName: target ? target.name : tpl.targetId,
        targetCode: target && target.code ? target.code : '',
        dir: tpl.dir,
        source: tpl.source,
        headline: tpl.headline,
        detail: tpl.detail,
        isTrue,
        strength: tpl.strength,
        status: 'unverified', // 'unverified' | 'checked_free' | 'verified_pro'
        guessedTruth: null,
        verifyNote: ''
      };
    });
  }

  // =========================================================================
  // 5.1 v3.0 身高·体重·BMI·颜值动态生理引擎
  // =========================================================================
  const HEIGHT_CURVE_MALE = [0.285, 0.425, 0.495, 0.545, 0.59, 0.63, 0.665, 0.70, 0.735, 0.768, 0.80, 0.835, 0.875, 0.915, 0.948, 0.972, 0.988, 0.996, 1.0, 1.0];
  const HEIGHT_CURVE_FEMALE = [0.30, 0.445, 0.52, 0.57, 0.62, 0.66, 0.70, 0.735, 0.77, 0.808, 0.848, 0.89, 0.93, 0.96, 0.98, 0.992, 0.998, 1.0, 1.0, 1.0];

  function getGrowthCurveHeight(age, gender, adultPot) {
    const a = clamp(Math.floor(age || 0), 0, 19);
    const curve = gender === '女' ? HEIGHT_CURVE_FEMALE : HEIGHT_CURVE_MALE;
    return +(adultPot * curve[a]).toFixed(1);
  }

  function getIdealWeight(age, height, gender) {
    if (age <= 0) return 3.5;
    if (age === 1) return 10.2;
    if (age === 2) return 12.6;
    const hM = Math.max(0.5, height / 100);
    if (age < 18) {
      const targetBmi = 15.2 + clamp((age - 3) * 0.34, 0, 5.2);
      return +(targetBmi * hM * hM).toFixed(1);
    }
    const targetBmi = gender === '女' ? 20.2 : 21.8;
    return +(targetBmi * hM * hM).toFixed(1);
  }

  function calcBMI(s) {
    if (!s || !s.body || !s.body.height) return 21.0;
    const hM = Math.max(0.5, s.body.height / 100);
    return +(s.body.weight / (hM * hM)).toFixed(1);
  }

  function getBodyShape(s) {
    if (!s || !s.body) return { key: 'normal', label: '匀称标准', tone: 'badge-primary', looksMod: 0, healthMod: 0 };
    const b = s.body;
    const bmi = calcBMI(s);
    if (s.age < 16) {
      const ideal = getIdealWeight(s.age, b.height, s.gender);
      const ratio = b.weight / Math.max(3, ideal);
      if (ratio < 0.84) return { key: 'thin', label: '偏瘦单薄', tone: 'badge-muted', looksMod: -1, healthMod: -1 };
      if (ratio <= 1.15) return { key: 'normal', label: '成长匀称', tone: 'badge-success', looksMod: 2, healthMod: 1 };
      if (ratio <= 1.30) return { key: 'chubby', label: '圆润微胖', tone: 'badge-warning', looksMod: -2, healthMod: -1 };
      return { key: 'fat', label: '偏胖需控糖', tone: 'badge-error', looksMod: -5, healthMod: -2 };
    }
    if (bmi < 18.4) return { key: 'thin', label: s.gender === '女' ? '纤细骨感' : '偏瘦单薄', tone: 'badge-muted', looksMod: s.gender === '女' ? 1 : -3, healthMod: -1 };
    if (bmi <= 23.9) {
      if ((b.fitScore || 0) >= 65) {
        return { key: 'fit', label: s.gender === '女' ? '马甲线女神' : '穿衣显瘦型男', tone: 'badge-success', looksMod: 7, healthMod: 2 };
      }
      return { key: 'normal', label: '标准匀称', tone: 'badge-primary', looksMod: 2, healthMod: 1 };
    }
    if (bmi <= 27.9) {
      if ((b.fitScore || 0) >= 72) {
        return { key: 'fit', label: '壮硕肌肉体格', tone: 'badge-primary', looksMod: 2, healthMod: 1 };
      }
      return { key: 'chubby', label: '微胖幸福肥', tone: 'badge-warning', looksMod: -4, healthMod: -1 };
    }
    if (bmi <= 31.9) return { key: 'fat', label: '明显发福', tone: 'badge-error', looksMod: -10, healthMod: -3 };
    return { key: 'obese', label: '重度肥胖预警', tone: 'badge-error', looksMod: -16, healthMod: -5 };
  }

  function getHairStatus(s) {
    const b = (s && s.body) || {};
    const hair = typeof b.hair === 'number' ? b.hair : 92;
    const hasWig = Boolean(b.hasWig);
    const curQ = (s ? (s.age || 0) * 4 + (s.quarter || 1) : 0);
    const prevented = Boolean(b.hairPreventUntilQ && b.hairPreventUntilQ >= curQ);
    let label = '浓密乌黑', tone = 'badge-success', rawLooks = 0, rawCharm = 0;
    if (hair < 25) { label = '地中海危'; tone = 'badge-error'; rawLooks = 14; rawCharm = 12; }
    else if (hair < 50) { label = '头顶稀疏'; tone = 'badge-warning'; rawLooks = 9; rawCharm = 7; }
    else if (hair < 75) { label = '发际后移'; tone = 'badge-warning'; rawLooks = 4; rawCharm = 3; }
    const wigFactor = hasWig ? 0.15 : 1.0;
    const looksPenalty = Math.round(rawLooks * wigFactor);
    const charmPenalty = Math.round(rawCharm * wigFactor);
    if (hasWig && hair < 75) { label = '高定假发'; tone = 'badge-primary'; }
    return { hair, label, tone, looksPenalty, charmPenalty, hasWig, prevented };
  }

  function recomputeDynamicLooks(s) {
    if (!s || !s.body) return;
    const b = s.body;
    const sh = getBodyShape(s);
    const hs = getHairStatus(s);
    const age = s.age || 0;
    let ageMod = 0;
    if (age >= 16 && age <= 28) ageMod = 3;
    else if (age > 32 && age <= 52) ageMod = -Math.round((age - 32) * 0.35);
    else if (age > 52) ageMod = -7 - Math.round((age - 52) * 0.42);
    // 健身与医美保养抵消自然衰老！
    if (ageMod < 0) {
      const antiAge = Math.floor((b.fitScore || 0) / 18) + Math.floor((b.styleBonus || 0) / 6);
      ageMod = Math.min(0, ageMod + antiAge);
    }
    const statMod = Math.round(((s.stats.health - 62) * 0.14) + ((s.stats.mood - 60) * 0.08));
    const fitMod = Math.round(((b.fitScore || 50) - 50) * 0.14);
    const styleMod = Math.round((b.styleBonus || 0) * 0.5);
    const target = clamp(roundInt((b.baseLooks || 65) + sh.looksMod + ageMod + statMod + fitMod + styleMod - hs.looksPenalty), 18, 99);
    // 平滑趋近目标颜值，同时保留主动保养带来的即时提升
    b.looks = clamp(roundInt(b.looks * 0.45 + target * 0.55), 18, 99);
    if (b.looks > (b.peakLooks || 0)) b.peakLooks = b.looks;
  }

  function adjustBody(s, fx) {
    if (!s || !fx) return '';
    ensureV22State(s);
    const b = s.body;
    const notes = [];
    const ideal = getIdealWeight(s.age, b.height, s.gender);
    let wDelta = 0;
    if (typeof fx.weightDelta === 'number') wDelta += fx.weightDelta;
    if (typeof fx.weightSmart === 'number') {
      wDelta += b.weight > ideal * 0.92 ? fx.weightSmart : fx.weightSmart * 0.25;
    } else if (fx.weightSmart === 'sculpt' || fx.weightSmart === 'sculpt_pro') {
      const power = fx.weightSmart === 'sculpt_pro' ? 1.7 : 1.1;
      if (b.weight > ideal + 1.5) wDelta -= power;
      else if (b.weight < ideal - 2.0) wDelta += power * 0.7;
      else wDelta -= 0.25;
    }
    if (wDelta !== 0) {
      const minW = s.age < 16 ? Math.max(3, ideal * 0.68) : 36;
      const maxW = s.age < 16 ? Math.max(12, ideal * 1.65) : 158;
      const before = b.weight;
      b.weight = +clamp(b.weight + wDelta, minW, maxW).toFixed(1);
      const diff = +(b.weight - before).toFixed(1);
      if (Math.abs(diff) >= 0.1) notes.push(`体重${diff > 0 ? '+' : ''}${diff}kg`);
    }
    if (fx.fit) {
      b.fitScore = clamp(roundInt(b.fitScore + fx.fit), 0, 100);
      notes.push(`体能${fx.fit > 0 ? '+' : ''}${fx.fit}`);
      if (fx.fit > 0 && typeof fx.exercise !== 'number') {
        const exAdd = Math.max(1, Math.round(fx.fit * 0.9));
        b.exercise = clamp(roundInt((b.exercise ?? 50) + exAdd), 0, 100);
      }
      // 成长期锻炼助力多长个儿！
      if (fx.fit >= 5 && s.age >= 6 && s.age <= 19 && Math.random() < 0.35) {
        const cap = s.gender === '女' ? 182 : 196;
        if (b.adultHeightPot < cap) {
          b.adultHeightPot = +(Math.min(cap, b.adultHeightPot + 0.4)).toFixed(1);
          b.height = +Math.max(b.height, getGrowthCurveHeight(s.age, s.gender, b.adultHeightPot)).toFixed(1);
          notes.push('身高潜力↑');
        }
      }
    }
    if (typeof fx.exercise === 'number' && fx.exercise !== 0) {
      b.exercise = clamp(roundInt((b.exercise ?? 50) + fx.exercise), 0, 100);
      notes.push(`锻炼${fx.exercise > 0 ? '+' : ''}${fx.exercise}`);
    }
    if (typeof fx.diet === 'number' && fx.diet !== 0) {
      b.diet = clamp(roundInt((b.diet ?? 60) + fx.diet), 0, 100);
      notes.push(`饮食${fx.diet > 0 ? '+' : ''}${fx.diet}`);
    }
    if (typeof fx.hair === 'number' && fx.hair !== 0) {
      b.hair = clamp(roundInt((b.hair ?? 92) + fx.hair), 5, 100);
      notes.push(`发量${fx.hair > 0 ? '+' : ''}${fx.hair}`);
    }
    if (fx.style) {
      b.styleBonus = clamp(roundInt((b.styleBonus || 0) + fx.style), 0, 30);
    }
    if (fx.looks) {
      b.baseLooks = clamp(roundInt((b.baseLooks || 65) + Math.round(fx.looks * 0.35)), 35, 96);
      b.looks = clamp(roundInt(b.looks + fx.looks), 18, 99);
      if (b.looks > (b.peakLooks || 0)) b.peakLooks = b.looks;
      notes.push(`颜值${fx.looks > 0 ? '+' : ''}${fx.looks}`);
    }
    if (b.height > (b.peakHeight || 0)) b.peakHeight = b.height;
    return notes.join(' · ');
  }

  function evolveBodyQuarter(s) {
    ensureV22State(s);
    const b = s.body;
    const ideal = getIdealWeight(s.age, b.height, s.gender);
    let wDrift = 0;
    let fitDrift = 0;
    let exDrift = -2;
    let dietDrift = -1;

    if (s.age < 18) {
      // 未成年期：随成长自然微调，不会把婴儿期几百克误差放大成巨胖
      wDrift = (ideal - b.weight) * 0.12 + rand(-0.18, 0.22);
      const naturalFit = clamp(roundInt(s.stats.health * 0.72), 35, 78);
      if (b.fitScore < naturalFit) fitDrift = 2;
      else if (b.fitScore > naturalFit + 8) fitDrift = -1;
      exDrift = s.age >= 6 ? -1 : 0;
      dietDrift = (s.parents && (s.parents.fatherAlive || s.parents.motherAlive)) ? 1 : -1;
    } else {
      let targetMult = 1.02;
      wDrift = rand(-0.35, 0.35);
      fitDrift = -1;
      const tr = s.career.hasJob && !s.career.isRetired ? s.career.trackId : null;
      if (tr === 'tech' || tr === 'pro') {
        // 久坐高压过劳肥 + 熬夜消耗颜值、锻炼与饮食
        targetMult += b.fitScore >= 68 ? 0.04 : 0.22;
        wDrift += b.fitScore >= 68 ? rand(-0.1, 0.2) : rand(0.15, 0.55);
        fitDrift -= 2;
        exDrift = -3;
        dietDrift = -3;
        if (b.fitScore < 55 && Math.random() < 0.4) b.looks = clamp(b.looks - 1, 18, 99);
      } else if (tr === 'gov') {
        targetMult += s.age >= 28 ? 0.18 : 0.06;
        wDrift += s.age >= 28 ? rand(0.10, 0.40) : rand(0.0, 0.20);
        fitDrift -= 1;
        exDrift = -2;
        dietDrift = -2;
      } else if (tr === 'athlete') {
        targetMult = 0.98;
        wDrift += b.weight > ideal ? -0.8 : 0.2;
        fitDrift += 4;
        exDrift = 4;
        dietDrift = 2;
      } else if (tr === 'media') {
        targetMult = 0.95;
        wDrift += b.weight > ideal + 2 ? -0.55 : rand(-0.2, 0.15);
        b.styleBonus = clamp((b.styleBonus || 0) + 1, 0, 30);
        exDrift = -1;
        dietDrift = -2;
      } else if (s.finance.ventures.length > 0) {
        const busiest = getBusiestVenturePhase(s);
        targetMult += busiest === 'early' ? 0.20 : (busiest === 'mid' ? 0.14 : 0.08);
        wDrift += rand(0.08, busiest === 'early' ? 0.50 : 0.30);
        fitDrift -= busiest === 'early' ? 2 : 1;
        exDrift = busiest === 'early' ? -4 : (busiest === 'mid' ? -3 : -1);
        dietDrift = busiest === 'early' ? -4 : (busiest === 'mid' ? -2 : 0);
      } else if (s.career.isRetired || s.career.semiRetired) {
        // 退休/半退休作息更规律，饮食温和回升至 68（再高仍需坚持自己做饭养生）
        targetMult = s.age >= 72 ? 0.98 : (b.fitScore >= 60 ? 1.02 : 1.12);
        wDrift += s.age >= 72 ? rand(-0.45, 0.15) : (b.fitScore >= 60 ? rand(-0.2, 0.2) : rand(0.0, 0.25));
        exDrift = -1;
        dietDrift = (b.diet ?? 60) < 68 ? 1 : 0;
      }
      // 30~58岁久坐缺乏锻炼更容易自然发福，保持体能 >= 68 则稳定在理想体重附近
      if (s.age >= 30 && s.age <= 58 && b.fitScore < 58) targetMult += 0.12;
      if (b.fitScore >= 70) targetMult = Math.min(targetMult, 1.02);
      // 生理代谢稳态回拉：避免盲点百年后体重无限制飙升至上限
      const setPoint = ideal * targetMult;
      wDrift += (setPoint - b.weight) * 0.085;
      if (s.stats.mood < 25) wDrift += Math.random() < 0.5 ? 0.55 : -0.65;
    }

    const minW = s.age < 16 ? Math.max(3, ideal * 0.78) : 38;
    const maxW = s.age < 16 ? Math.max(12, ideal * 1.35) : 148;
    b.weight = +clamp(b.weight + wDrift, minW, maxW).toFixed(1);
    const fitFloor = s.age < 18 ? 30 : Math.min(35, Math.round(s.stats.health * 0.35));
    b.fitScore = clamp(roundInt(b.fitScore + fitDrift), fitFloor, 100);
    const exFloor = s.age < 18 ? 38 : 26;
    const dietFloor = s.age < 18 ? 45 : 32;
    b.exercise = clamp(roundInt((b.exercise ?? 50) + exDrift), Math.min(exFloor, b.exercise ?? 50), 100);
    b.diet = clamp(roundInt((b.diet ?? 60) + dietDrift), Math.min(dietFloor, b.diet ?? 60), 100);
    // v5.4 发量与脱发演化（26岁+受年龄、高压工作/创业初期、熬夜与饮食影响，提前预防可大幅减缓）
    if (s.age >= 26) {
      const curQ = s.age * 4 + (s.quarter || 1);
      const prevented = Boolean(b.hairPreventUntilQ && b.hairPreventUntilQ >= curQ);
      const tr = s.career && s.career.hasJob && !s.career.isRetired ? s.career.trackId : null;
      let lossProb = s.age >= 45 ? 0.34 : (s.age >= 35 ? 0.26 : 0.14);
      if (tr === 'tech' || tr === 'pro' || getBusiestVenturePhase(s) === 'early') lossProb += 0.16;
      if ((b.diet ?? 60) < 42 || (s.stats.energy ?? 70) < 35) lossProb += 0.12;
      if (s.gender === '女') lossProb *= 0.65;
      if (prevented) lossProb *= 0.42;
      if (Math.random() < lossProb) {
        const drop = prevented ? 1 : randInt(1, 3);
        b.hair = clamp(roundInt((b.hair ?? 92) - drop), 8, 100);
      }
      if (b.hasWig && (b.hair ?? 92) < 55 && Math.random() < 0.03) {
        s.stats.mood = clamp(s.stats.mood - 2, 0, STAT_CAPS.mood);
        addLog(s, '生活插曲', '出门遇阵风假发差点移位', '幸好眼疾手快一把按住，心跳漏了半拍！');
      }
    }
    b.styleBonus = clamp(roundInt((b.styleBonus || 0) - 1), 0, 30);

    recomputeDynamicLooks(s);

    // 体型、发量、锻炼与饮食反哺健康与魅力
    const sh = getBodyShape(s);
    const hs = getHairStatus(s);
    if (s.age >= 18) {
      if (sh.healthMod < 0 && Math.random() < 0.45) {
        s.stats.health = clamp(s.stats.health + sh.healthMod, 5, 100);
      } else if (sh.key === 'fit' && Math.random() < 0.45) {
        s.stats.health = clamp(s.stats.health + 1, 0, 100);
      }
      if (hs.charmPenalty >= 7 && Math.random() < 0.32) {
        s.stats.charm = clamp(s.stats.charm - 1, 10, STAT_CAPS.charm);
      }
      if (b.exercise >= 70 && b.diet >= 70) {
        s.stats.health = clamp(s.stats.health + 1, 0, STAT_CAPS.health);
        b.fitScore = clamp(b.fitScore + 1, 0, 100);
      } else if (s.age >= 35 && s.stats.health > 30 && (b.exercise < 30 || b.diet < 35) && Math.random() < 0.28) {
        s.stats.health = clamp(s.stats.health - 1, 25, STAT_CAPS.health);
      }
      if (b.looks >= 82 && Math.random() < 0.35) s.stats.charm = clamp(s.stats.charm + 1, 0, 100);
      if (b.looks <= 38 && Math.random() < 0.35) s.stats.charm = clamp(s.stats.charm - 1, 10, 100);
    }

    // 刷新本季 6 点精力动态分配与彩票奖池/焦点赛事
    refreshQuarterAP(s);
    s.lottery.quarterlyBets = 0;
    s.lottery.jackpotPool = clamp(roundInt(s.lottery.jackpotPool + rand(-6000000, 12000000)), 8000000, 120000000);
    if (SPORTS_MATCH_POOL.length) {
      const m = pick(SPORTS_MATCH_POOL);
      s.lottery.currentMatch = { ...m, id: uid(), betDone: false };
    }
  }

  function evolveBodyAnnual(s) {
    ensureV22State(s);
    const b = s.body;
    if (s.age <= 19) {
      const prevIdeal = Math.max(3.2, getIdealWeight(Math.max(0, s.age - 1), b.height, s.gender));
      const rawRatio = clamp(b.weight / prevIdeal, 0.84, 1.24);
      // 抽条长个时会自然淡化部分婴儿肥
      const dampRatio = 1 + (rawRatio - 1) * 0.72;
      if (s.age >= 6 && (s.stats.health >= 76 || b.fitScore >= 65) && Math.random() < 0.35) {
        const cap = s.gender === '女' ? 182 : 196;
        b.adultHeightPot = +(Math.min(cap, b.adultHeightPot + rand(0.2, 0.5))).toFixed(1);
      }
      b.height = getGrowthCurveHeight(s.age, s.gender, b.adultHeightPot);
      const nextIdeal = getIdealWeight(s.age, b.height, s.gender);
      b.weight = +(nextIdeal * dampRatio + rand(-0.35, 0.35)).toFixed(1);
    } else if (s.age >= 62) {
      const shrink = (b.fitScore >= 65 || s.stats.health >= 75) ? rand(0.04, 0.09) : rand(0.10, 0.20);
      b.height = +Math.max(138, b.height - shrink).toFixed(1);
    }
    if (b.height > (b.peakHeight || 0)) b.peakHeight = b.height;
    recomputeDynamicLooks(s);
  }

  function randomLuckyNumbers() {
    const reds = [];
    while (reds.length < 6) {
      const n = randInt(1, 33);
      if (!reds.includes(n)) reds.push(n);
    }
    reds.sort((a, b) => a - b);
    return { red: reds, blue: randInt(1, 16) };
  }

  function ensureV22State(s) {
    if (!s || !s.finance) return s;
    s.version = APP_VERSION;
    if (!s.flags) s.flags = {};
    if (!Array.isArray(s.flags.recentChoiceIds)) s.flags.recentChoiceIds = [];
    if (!Array.isArray(s.flags.recentEventIds)) s.flags.recentEventIds = [];
    if (!Array.isArray(s.flags.seenFateIds)) s.flags.seenFateIds = [];
    if (typeof s.flags.fateCooldown !== 'number') s.flags.fateCooldown = 0;

    // 同步 10 只基金（仅在缺失或旧档迁移时补全，绝不破坏已有对象引用）
    if (!Array.isArray(s.finance.funds) || s.finance.funds.length !== FUND_CATALOG.length) {
      const fundMap = new Map((s.finance.funds || []).map(f => [f.id, f]));
      s.finance.funds = FUND_CATALOG.map(tpl => {
        const old = fundMap.get(tpl.id);
        if (old) return Object.assign(old, { cat: tpl.cat, risk: tpl.risk, desc: tpl.desc, antiCycle: tpl.antiCycle || false });
        return {
          ...tpl, shares: 0, avgCost: tpl.nav,
          history: [+(tpl.nav * 0.96).toFixed(3), +(tpl.nav * 0.98).toFixed(3), +(tpl.nav * 0.99).toFixed(3), tpl.nav],
          lastChange: 0
        };
      });
    }

    // 同步 16 只股票（仅在缺失或旧档迁移时补全，绝不破坏已有对象引用）
    if (!Array.isArray(s.finance.stocks) || s.finance.stocks.length !== STOCK_CATALOG.length) {
      const stockMap = new Map((s.finance.stocks || []).map(x => [x.id, x]));
      s.finance.stocks = STOCK_CATALOG.map(tpl => {
        const old = stockMap.get(tpl.id);
        if (old) return Object.assign(old, { cat: tpl.cat, pe: tpl.pe, sector: tpl.sector, desc: tpl.desc, antiCycle: tpl.antiCycle || false });
        return {
          ...tpl, shares: 0, avgCost: tpl.price,
          history: [+(tpl.price * 0.94).toFixed(2), +(tpl.price * 0.97).toFixed(2), +(tpl.price * 0.99).toFixed(2), tpl.price],
          lastChange: 0
        };
      });
    }

    if (typeof s.finance.marketIndex !== 'number') s.finance.marketIndex = 3200.0;
    if (typeof s.finance.marketIndexChange !== 'number') s.finance.marketIndexChange = 0;
    if (!Array.isArray(s.finance.marketIndexHistory)) s.finance.marketIndexHistory = [3115, 3148, 3176, 3200];
    if (typeof s.finance.marketSentiment !== 'number') s.finance.marketSentiment = 52;
    if (typeof s.finance.marketDay !== 'number') s.finance.marketDay = 1;
    if (typeof s.finance.dailyPulseUsed !== 'number') s.finance.dailyPulseUsed = 0;
    if (!Array.isArray(s.finance.intelHistory)) s.finance.intelHistory = [];
    if (!Array.isArray(s.finance.marketIntel) || s.finance.marketIntel.length === 0) {
      s.finance.marketIntel = generateDailyIntel(s);
    }

    for (const ent of (s.finance.entities || [])) {
      if (!ent.strategy) ent.strategy = 'balanced';
    }
    for (const v of (s.finance.ventures || [])) {
      if (typeof v.marketingBoost !== 'number') v.marketingBoost = 0;
    }

    // v3.0 身体（身高、体重、颜值、体能）自动补全与老存档迁移
    if (!s.body || typeof s.body.height !== 'number') {
      const pot = s.gender === '女' ? randInt(156, 174) : randInt(168, 188);
      const h = getGrowthCurveHeight(s.age || 0, s.gender, pot);
      const w = +(getIdealWeight(s.age || 0, h, s.gender) * rand(0.93, 1.09)).toFixed(1);
      const baseLooks = clamp(roundInt((s.stats ? s.stats.charm : 60) * 0.65 + randInt(18, 36)), 42, 92);
      s.body = {
        height: h,
        adultHeightPot: pot,
        weight: w,
        baseLooks,
        looks: baseLooks,
        peakLooks: baseLooks,
        peakHeight: h,
        fitScore: clamp(roundInt((s.stats ? s.stats.health : 65) * 0.72), 25, 85),
        exercise: clamp(roundInt((s.stats ? s.stats.health : 65) * 0.68), 30, 80),
        diet: randInt(56, 74),
        hair: randInt(88, 98),
        hasWig: false,
        hairPreventUntilQ: 0,
        styleBonus: 0
      };
      recomputeDynamicLooks(s);
    }
    if (typeof s.body.exercise !== 'number') s.body.exercise = clamp(roundInt((s.body.fitScore || 50) * 0.9), 25, 85);
    if (typeof s.body.diet !== 'number') s.body.diet = 62;
    if (typeof s.body.hair !== 'number') s.body.hair = 92;
    if (typeof s.body.hasWig !== 'boolean') s.body.hasWig = false;
    if (typeof s.body.hairPreventUntilQ !== 'number') s.body.hairPreventUntilQ = 0;

    // v3.0 / v5.3 6点精力动态调配与日常休闲系统状态
    if (!s.daily) {
      s.daily = {
        energy: 5,
        maxEnergy: 5,
        totalAP: 6,
        busyAP: 1,
        totalCount: 0,
        counts: {},
        cookingLv: 0,
        workoutTotal: 0,
        fishingBigCatch: 0,
        lastNote: ''
      };
    }
    if (typeof s.daily.totalAP !== 'number') s.daily.totalAP = 6;
    if (typeof s.daily.busyAP !== 'number') s.daily.busyAP = Math.max(0, 6 - (s.daily.maxEnergy || 4));
    if (Array.isArray(s.children)) {
      for (const c of s.children) {
        if (!c.direction) c.direction = c.age < 6 ? '天真活泼' : '稳步成长';
        if (typeof c.careerBonus !== 'number') c.careerBonus = 1;
      }
    }
    if (!s.dailyFilter) s.dailyFilter = 'all';

    // v3.0 幸运彩票站状态
    if (!s.lottery) {
      const lucky = randomLuckyNumbers();
      s.lottery = {
        totalSpent: 0,
        totalWon: 0,
        jackpotCount: 0,
        bestWin: 0,
        quarterlyBets: 0,
        jackpotPool: roundInt(rand(18000000, 68000000)),
        luckyRed: lucky.red,
        luckyBlue: lucky.blue,
        lastDraw: null,
        history: [],
        currentMatch: SPORTS_MATCH_POOL.length ? { ...pick(SPORTS_MATCH_POOL), id: uid(), betDone: false } : null
      };
    }

    if (!s.stockFilter) s.stockFilter = 'all';
    if (!s.fundFilter) s.fundFilter = 'all';
    if (!s.entityFilter) s.entityFilter = 'all';
    if (!s.startupFilter) s.startupFilter = 'all';
    if (!s.flags.lastDelta) s.flags.lastDelta = null;
    ensureV40State(s);
    return s;
  }

  // =========================================================================
  // 5.1 v4.0 精力、当前状态、人际关系表与路线成功率引擎
  // =========================================================================
  function getRelationTier(score) {
    if (score >= 90) return { label: '生死之交', cls: 'badge-success' };
    if (score >= 76) return { label: '铁杆挚友', cls: 'badge-primary' };
    if (score >= 60) return { label: '关系要好', cls: 'badge-primary' };
    if (score >= 42) return { label: '普通往来', cls: 'badge-muted' };
    if (score >= 22) return { label: '日渐疏远', cls: 'badge-warning' };
    return { label: '几近陌路', cls: 'badge-error' };
  }

  function ensureV40State(s) {
    if (!s || !s.stats) return s;
    if (s.parents) {
      if (!s.parents.fatherTrait) s.parents.fatherTrait = pick(PARENT_PERSONALITIES);
      if (!s.parents.motherTrait) s.parents.motherTrait = pick(PARENT_PERSONALITIES);
      if (!s.parents.parentingStyle) s.parents.parentingStyle = pick(PARENTING_STYLES);
    }
    if (typeof s.stats.energy !== 'number') s.stats.energy = 75;
    if (!s.flags) s.flags = {};
    if (!s.flags.relInteractUsed || typeof s.flags.relInteractUsed !== 'object') s.flags.relInteractUsed = {};
    if (!s.relations || typeof s.relations !== 'object') {
      const bestieName = randomFullName(s.gender || '男');
      const bizName = randomFullName(Math.random() < 0.5 ? '男' : '女');
      s.relations = {
        parents: { id: 'parents', role: '父母', name: '父亲 / 母亲', icon: '🏡', score: s.parents ? s.parents.relation : 78, unlocked: true, lastNote: '血浓于水的原生家庭' },
        partner: { id: 'partner', role: '女朋友/伴侣', name: '尚未结缘', icon: '❤️', score: 0, unlocked: false, lastNote: '等待缘分降临' },
        inlaws: { id: 'inlaws', role: '岳父岳母/公婆', name: '亲家二老', icon: '🧧', score: 62, unlocked: false, lastNote: '婚后亲家走动' },
        children: { id: 'children', role: '子女', name: '暂无子女', icon: '👶', score: 0, unlocked: false, lastNote: '家有儿女' },
        bestie: { id: 'bestie', role: '死党/发小', name: bestieName, icon: '🤜', score: randInt(62, 74), unlocked: (s.age || 0) >= 6, lastNote: '从小一起长大的铁杆' },
        friends: { id: 'friends', role: '朋友/同学圈', name: '同窗与社交圈', icon: '🥂', score: randInt(50, 62), unlocked: (s.age || 0) >= 6, lastNote: '日常往来与口碑人脉' },
        biz_partner: { id: 'biz_partner', role: '生意伙伴/贵人', name: bizName, icon: '🤝', score: randInt(48, 58), unlocked: false, lastNote: '职场与生意核心搭档' }
      };
    }
    syncRelations(s);
    computeLifeStatus(s);
    return s;
  }

  function syncRelations(s) {
    if (!s || !s.relations) return;
    const r = s.relations;
    // 父母同步
    if (r.parents && s.parents) {
      r.parents.score = clamp(roundInt(s.parents.relation), 0, 100);
      r.parents.unlocked = Boolean(s.parents.fatherAlive || s.parents.motherAlive);
      r.parents.name = `${s.parents.fatherAlive ? '父' : ''}${s.parents.fatherAlive && s.parents.motherAlive ? ' / ' : ''}${s.parents.motherAlive ? '母' : ''}` || '双亲已故';
    }
    // 伴侣/女朋友同步
    if (r.partner && s.romance) {
      const p = s.romance.partner;
      if (p) {
        r.partner.unlocked = true;
        r.partner.role = s.romance.status === 'married' ? '伴侣/配偶' : (p.gender === '女' ? '女朋友' : '男朋友');
        r.partner.name = p.name;
        r.partner.score = clamp(roundInt(p.affection), 0, 100);
      } else {
        r.partner.unlocked = false;
      }
    }
    // 岳父岳母/公婆
    if (r.inlaws && s.romance) {
      if (s.romance.status === 'married' && s.romance.partner) {
        r.inlaws.unlocked = true;
        r.inlaws.role = s.romance.partner.gender === '女' ? '岳父岳母' : '公公婆婆';
        r.inlaws.name = `${s.romance.partner.name}父母`;
      } else if (s.romance.status !== 'married') {
        r.inlaws.unlocked = false;
      }
    }
    // 子女同步
    if (r.children) {
      if (Array.isArray(s.children) && s.children.length > 0) {
        r.children.unlocked = true;
        r.children.name = s.children.map(c => c.name).join('、');
        const avgBond = s.children.reduce((sum, c) => sum + (c.bond || 60), 0) / s.children.length;
        r.children.score = clamp(roundInt(avgBond), 0, 100);
      } else {
        r.children.unlocked = false;
      }
    }
    // 死党 / 朋友
    if (r.bestie && s.age >= 6) r.bestie.unlocked = true;
    if (r.friends && s.age >= 6) r.friends.unlocked = true;
    // 生意伙伴 / 职场贵人
    if (r.biz_partner) {
      const hasBizOrJob = s.age >= 18 && (
        (s.career && s.career.hasJob) ||
        (s.finance && ((s.finance.ventures && s.finance.ventures.length > 0) || (s.finance.entities && s.finance.entities.length > 0)))
      );
      if (hasBizOrJob) r.biz_partner.unlocked = true;
      r.biz_partner.role = (s.finance && ((s.finance.ventures && s.finance.ventures.length > 0) || (s.finance.entities && s.finance.entities.length > 0)))
        ? '生意伙伴' : '职场贵人';
    }
  }

  function adjustRelation(s, key, delta, note = '') {
    if (!s || !delta) return '';
    ensureV40State(s);
    const rel = s.relations[key];
    if (!rel || !rel.unlocked) return '';
    rel.score = clamp(roundInt(rel.score + delta), 0, 100);
    if (note) rel.lastNote = note;
    if (key === 'parents' && s.parents) s.parents.relation = rel.score;
    else if (key === 'partner' && s.romance && s.romance.partner) s.romance.partner.affection = rel.score;
    else if (key === 'children' && Array.isArray(s.children)) {
      for (const c of s.children) c.bond = clamp(roundInt((c.bond || 60) + delta), 0, 100);
    }
    return `${rel.role}${delta > 0 ? '+' : ''}${delta}`;
  }

  // v5.3 创业三阶段（初期/中期/后期）判定与 6 点精力动态分配引擎
  function getVenturePhase(v) {
    if (!v) return { key: 'early', label: '创业初期·拓荒', short: '初期·拓荒', busyAP: 4, tone: 'badge-warning', desc: '事必躬亲极度繁忙，主业占用4/6精力' };
    const q = v.quartersActive || v.ageQuarters || 0;
    if (v.isIPO || q >= 20 || (v.stage || 0) >= 3) {
      return { key: 'late', label: '创业后期·成熟', short: '后期·成熟', busyAP: 2, tone: 'badge-success', desc: '体系运转稳定分红，主业仅占2/6精力' };
    }
    if (q >= 8 || (v.stage || 0) >= 2) {
      return { key: 'mid', label: '创业中期·扩张', short: '中期·扩张', busyAP: 3, tone: 'badge-primary', desc: '招兵买马高压扩张，主业占用3/6精力' };
    }
    return { key: 'early', label: '创业初期·拓荒', short: '初期·拓荒', busyAP: 4, tone: 'badge-warning', desc: '事必躬亲极度繁忙，主业占用4/6精力' };
  }

  function getBusiestVenturePhase(s) {
    const list = (s && s.finance && Array.isArray(s.finance.ventures)) ? s.finance.ventures : [];
    if (!list.length) return 'none';
    const phases = list.map(v => getVenturePhase(v).key);
    if (phases.includes('early')) return 'early';
    if (phases.includes('mid')) return 'mid';
    return 'late';
  }

  function computeQuarterAPBudget(s, lsOverride) {
    const totalAP = 6;
    const ls = lsOverride || (s && s.lifeStatus) || null;
    let busyAP = 2;
    if (ls) {
      if (typeof ls.busyAP === 'number') busyAP = ls.busyAP;
      else if (ls.mode === 'business') busyAP = 3;
      else if (ls.mode === 'exam_prep') busyAP = 4;
      else if (ls.mode === 'research') busyAP = 3;
      else if (ls.mode === 'career') busyAP = ls.subTag === '高压疲累' ? 3 : 2;
      else if (ls.mode === 'student') busyAP = 2;
      else if (ls.mode === 'semi_retired') busyAP = 1;
      else if (ls.mode === 'relax' || ls.mode === 'entertain' || ls.mode === 'childhood') busyAP = 0;
    }
    // 请保姆可分担家务，解放 1 点精力
    if (s && Array.isArray(s.nannies) && s.nannies.length > 0 && busyAP > 0) {
      busyAP = Math.max(0, busyAP - 1);
    }
    let freeAP = totalAP - busyAP;
    // 长期精力值极低（<25）或中年经常被工作打扰时，本季可支配精力再减 1 点（最低保底 1 点）
    if (s && s.stats && typeof s.stats.energy === 'number' && s.stats.energy < 25) {
      freeAP = Math.max(1, freeAP - 1);
    }
    if (s && s.flags && s.flags.workDisturbedQ === (s.age * 4 + s.quarter)) {
      freeAP = Math.max(1, freeAP - 1);
    }
    freeAP = clamp(freeAP, 1, totalAP);
    return { totalAP, busyAP: totalAP - freeAP, freeAP };
  }

  function refreshQuarterAP(s) {
    if (!s) return;
    if (!s.daily) s.daily = { energy: 5, maxEnergy: 5, totalAP: 6, busyAP: 1, totalCount: 0, counts: {}, cookingLv: 0, workoutTotal: 0, fishingBigCatch: 0, lastNote: '' };
    const ls = computeLifeStatus(s);
    const ap = computeQuarterAPBudget(s, ls);
    s.daily.totalAP = ap.totalAP;
    s.daily.busyAP = ap.busyAP;
    s.daily.maxEnergy = ap.freeAP;
    s.daily.energy = ap.freeAP;
  }

  function spendQuarterAP(s, cost, actionLabel = '此项安排') {
    ensureV22State(s);
    const cur = s.daily.energy || 0;
    const maxE = s.daily.maxEnergy || 4;
    const busy = s.daily.busyAP || (6 - maxE);
    if (cur < cost) {
      showToast(`⚡ 本季精力不足（需${cost}点，剩余 ${cur}/${maxE} 点；总6点中当前状态占用 ${busy} 点），下季自动刷新！`, 'warning');
      return false;
    }
    s.daily.energy = cur - cost;
    return true;
  }

  function computeLifeStatus(s) {
    if (!s) return null;
    if (!s.flags) s.flags = {};
    const recent = s.flags.recentActionMode || '';
    const recentRem = Math.max(0, s.flags.recentActionRemain || 0);
    const hasVenture = Boolean(s.finance && ((s.finance.ventures && s.finance.ventures.length > 0) || (s.finance.entities && s.finance.entities.length > 0)));
    const busiestPhase = getBusiestVenturePhase(s);
    const isExamYear = (s.age === 14 || s.age === 15 || s.age === 17 || s.age === 18 || Boolean(s.flags && s.flags.repeatedGaokao)) && !s.flags.gaokaoDone && s.age >= 12;
    const isResearch = s.stage === 'grad' || s.stage === 'phd' || (s.career && s.career.hasJob && s.career.trackId === 'research');
    const en = typeof s.stats.energy === 'number' ? s.stats.energy : 75;

    let st;
    if (s.career && s.career.semiRetired && !s.career.isRetired) {
      st = {
        mode: 'semi_retired', label: '半退休状态', subTag: '顾问悠闲', icon: '🍵', tone: 'badge-success', energyDelta: 7, busyAP: 1,
        durationText: `自在半退（已 ${s.flags.statusQuarters || 1} 季）`,
        effectTag: '精力+7/季 · 可支配5/6点 · 衰老减半',
        desc: '告别高强度内卷转为顾问/兼职节奏，主业仅占1点精力，支持「一年制」轻快推进'
      };
    } else if ((recent === 'relax' && recentRem > 0) || (s.career && s.career.isRetired)) {
      const rem = (s.career && s.career.isRetired) ? 0 : recentRem;
      st = {
        mode: 'relax', label: '放松休养', subTag: '惬意回血', icon: '🌿', tone: 'badge-success', energyDelta: 9, busyAP: 0,
        durationText: rem > 0 ? `剩余 ${rem} 季` : '长期持续（退休）',
        effectTag: '精力+9/季 · 可支配6/6点',
        desc: '劳逸结合养精蓄锐，6点精力全部自由支配，健康与心态稳步回升'
      };
    } else if (recent === 'entertain' && recentRem > 0) {
      st = {
        mode: 'entertain', label: '娱乐消遣', subTag: '畅快解压', icon: '🎮', tone: 'badge-primary', energyDelta: 5, busyAP: 1,
        durationText: `剩余 ${recentRem} 季`,
        effectTag: '精力+5/季 · 可支配5/6点',
        desc: '尽情放松心情大好，每季精力+5、心态+2，自由支配精力充沛'
      };
    } else if (hasVenture || (s.career && s.career.trackId === 'freelance')) {
      if (busiestPhase === 'early' || (busiestPhase === 'none' && en < 45)) {
        st = {
          mode: 'business', label: '创业初期', subTag: '拓荒极忙', icon: '🔥', tone: 'badge-warning', energyDelta: -8, busyAP: 4,
          durationText: `拓荒攻坚（已 ${s.flags.statusQuarters || 1} 季）`,
          effectTag: '精力-8/季 · 主业占4/6点 · 仅余2点',
          desc: '创业初期事必躬亲极度繁忙，主业占去4点精力，务必抽空兼顾锻炼饮食与家人'
        };
      } else if (busiestPhase === 'mid') {
        st = {
          mode: 'business', label: '创业中期', subTag: '扩张高压', icon: '📈', tone: 'badge-primary', energyDelta: -4, busyAP: 3,
          durationText: `扩张经营（已 ${s.flags.statusQuarters || 1} 季）`,
          effectTag: '精力-4/季 · 主业占3/6点 · 商业+6%',
          desc: '公司步入中期扩张，招人融资节奏紧凑，主业占3点精力，商业谈判成功率+6%'
        };
      } else {
        st = {
          mode: 'business', label: '创业后期', subTag: '体系成熟', icon: '🏛️', tone: 'badge-success', energyDelta: -1, busyAP: 2,
          durationText: `稳健运转（已 ${s.flags.statusQuarters || 1} 季）`,
          effectTag: '精力-1/季 · 主业占2/6点 · 商业+8%',
          desc: '企业进入成熟后期由团队协助运转，主业仅占2点精力，腾出大把时间陪伴家人养生！'
        };
      }
    } else if (isResearch || (recent === 'research' && recentRem > 0)) {
      st = {
        mode: 'research', label: '潜心研究', subTag: '科研攻坚', icon: '🔬', tone: 'badge-primary', energyDelta: -4, busyAP: 3,
        durationText: recent === 'research' && recentRem > 0 ? `专项攻坚 剩余 ${recentRem} 季` : `阶段持续（已 ${s.flags.statusQuarters || 1} 季）`,
        effectTag: '研究+10% · 主业占3/6点',
        desc: '深耕学术与技术攻关，研究成功率+10%，每季主业占3点精力'
      };
    } else if (isExamYear || (recent === 'exam' && recentRem > 0)) {
      const targetAge = s.age <= 15 ? 15 : 18;
      const qLeft = Math.max(1, (targetAge - s.age) * 4 + (2 - (s.quarter || 1)));
      st = {
        mode: 'exam_prep', label: '升学冲刺', subTag: '全力奋斗', icon: '📚', tone: 'badge-warning', energyDelta: -5, busyAP: 4,
        durationText: isExamYear ? `距大考 剩余 ${qLeft} 季` : `备考冲刺 剩余 ${recentRem} 季`,
        effectTag: '考试+8% · 主业占4/6点',
        desc: '挑灯夜战全力冲刺，考试/升学成功率+8%，学习占用4点精力'
      };
    } else if (s.career && s.career.hasJob) {
      const intense = en < 45 || ['tech', 'pro'].includes(s.career.trackId);
      const breezy = !intense && en >= 72 && (s.body ? (s.body.exercise ?? 50) >= 55 : true);
      const jobBusy = intense ? 2 : (breezy ? 0 : 1);
      const jobFree = 6 - jobBusy;
      st = {
        mode: 'career',
        label: '职业打拼',
        subTag: intense ? '高压忙碌' : (breezy ? '状态绝佳' : '稳健推进'),
        icon: '💼',
        tone: intense ? 'badge-warning' : (breezy ? 'badge-success' : 'badge-primary'),
        energyDelta: intense ? -5 : (breezy ? 0 : -2),
        busyAP: jobBusy,
        durationText: `在职持续（已 ${s.flags.statusQuarters || 1} 季）`,
        effectTag: intense ? `精力-5/季 · 可支配${jobFree}/6点` : `工作+6% · 可支配${jobFree}/6点`,
        desc: intense
          ? '高压岗位节奏偏紧，本季可支配4点精力，注意锻炼饮食、提防加班打扰'
          : (breezy ? '工作游刃有余且体能充沛，本季6点精力全额可支配！' : '普通职场稳健推进，本季5点精力可自由安排锻炼、饮食与陪伴家人')
      };
    } else if (s.age >= 3 && s.age <= 22) {
      st = {
        mode: 'student', label: '学生时代', subTag: '求学成长', icon: '🎒', tone: 'badge-primary', energyDelta: 3, busyAP: 2,
        durationText: `学龄阶段（已 ${s.flags.statusQuarters || 1} 季）`,
        effectTag: '精力+3/季 · 学业占2/6点',
        desc: '校园黄金成长期，学习稳步积累，每季有4点可自由支配精力'
      };
    } else {
      const qToKg = Math.max(1, (3 - s.age) * 4 + (3 - (s.quarter || 1)));
      st = {
        mode: 'childhood', label: '婴幼启蒙', subTag: '元气成长', icon: '🍼', tone: 'badge-success', energyDelta: 6, busyAP: 0,
        durationText: s.age < 3 ? `距入幼儿园 ${qToKg} 季` : `自在阶段（已 ${s.flags.statusQuarters || 1} 季）`,
        effectTag: '精力+6/季 · 自由6/6点',
        desc: '无忧无虑元气成长，6点精力自由分配，3岁入幼儿园起开启零花钱'
      };
    }

    const key = `${st.mode}:${st.subTag}`;
    if (s.flags.statusKey !== key) {
      s.flags.statusKey = key;
      s.flags.statusQuarters = 1;
    }
    const ap = computeQuarterAPBudget(s, st);
    st.totalAP = ap.totalAP;
    st.busyAP = ap.busyAP;
    st.freeAP = ap.freeAP;
    s.lifeStatus = st;
    if (s.daily) {
      s.daily.totalAP = ap.totalAP;
      s.daily.busyAP = ap.busyAP;
      s.daily.maxEnergy = ap.freeAP;
      if (s.daily.energy > ap.freeAP) s.daily.energy = ap.freeAP;
    }
    return st;
  }

  const PATH_PROFILES = {
    medical: { label: '就医/康复', attrText: '健康+家庭支持', recentMode: 'relax', energyCost: -2 },
    exam: { label: '考试', attrText: '智力+精力+心态', recentMode: 'exam', energyCost: -5 },
    edu: { label: '升学', attrText: '智力+学习底蕴+精力', recentMode: 'exam', energyCost: -4 },
    research: { label: '研究', attrText: '智力+精力+心态', recentMode: 'research', energyCost: -5 },
    career: { label: '工作', attrText: '情商+智力+精力+贵人', recentMode: 'career', energyCost: -4 },
    business: { label: '生意/创业', attrText: '情商+生意伙伴+智力+精力', recentMode: 'business', energyCost: -6 },
    social: { label: '社交/人际', attrText: '情商+魅力+人脉', recentMode: 'entertain', energyCost: -2 },
    health: { label: '休养/放松', attrText: '健康+精力', recentMode: 'relax', energyCost: 8 },
    entertain: { label: '娱乐/消费', attrText: '心态+精力', recentMode: 'entertain', energyCost: 5 },
    money_fix: { label: '花钱消灾', attrText: '可用现金', recentMode: '', energyCost: -1 },
    favor_fix: { label: '请人帮忙', attrText: '人际关系+情商', recentMode: '', energyCost: -2 }
  };

  function classifyChoicePath(s, ev, ch) {
    if (ch.pathType && PATH_PROFILES[ch.pathType]) return ch.pathType;
    const txt = `${ch.title || ''} ${ch.tag || ''} ${ch.desc || ''} ${ev.badge || ''} ${ev.title || ''}`;
    if (/医院|门诊|挂水|打针|儿科|吃药|急诊|高烧|发烧|咳嗽|流感|感冒|住院|手术|看病|支气管炎|骨折|肠胃炎|发炎|特需|硬扛|调理/.test(txt)) return 'medical';
    if (/高考|中考|月考|模考|奥赛|刷题|考公|考编|考证|CPA|法考|雅思|复读/.test(txt)) return 'exam';
    if (/科研|论文|导师|实验室|攻读|硕士|博士|学术|AI前沿|技术/.test(txt)) return 'research';
    if (/升学|实验小学|重点|中学|大学|专业|留学|学区|补习|培训|读书|学习|早教|幼儿园/.test(txt)) return 'edu';
    if (/创业|生意|商铺|开店|合伙|融资|客户|摆摊|副业|带货|私活|投资|股市|基金|财报/.test(txt)) return 'business';
    if (/跳槽|猎头|加班|升职|岗位|大厂|上班|职场|内推|项目|老板|谈薪/.test(txt)) return 'career';
    if (/休息|睡觉|躺平|散养|养伤|体检|健身|运动|跑步|打球|旅游|度假|早茶|康养|慢走/.test(txt)) return 'health';
    if (/游戏|开黑|电影|玩乐|逛街|聚会|娱乐|享受/.test(txt)) return 'entertain';
    if (/相亲|表白|约会|校友|人脉|论坛|社交|朋友|死党|结婚|家庭|伴侣|父母/.test(txt)) return 'social';
    if (ch.slot === 'grow') return (s.stage === 'grad' || s.stage === 'phd') ? 'research' : (s.age <= 22 ? 'edu' : 'career');
    if (ch.slot === 'wealth') return s.age <= 22 ? 'career' : 'business';
    if (ch.slot === 'social') return 'social';
    if (ch.slot === 'life') return 'health';
    return s.age <= 3 ? 'health' : (s.age <= 18 ? 'edu' : 'career');
  }

  function calcChoiceMeta(s, ev, ch) {
    ensureV40State(s);
    const pathKey = classifyChoicePath(s, ev, ch);
    const prof = PATH_PROFILES[pathKey] || PATH_PROFILES.career;
    const st = s.stats;
    const en = st.energy;
    const ls = s.lifeStatus || computeLifeStatus(s);
    const r = s.relations;
    const studyEff = (s.education && typeof s.education.studyEffort === 'number') ? s.education.studyEffort : 50;
    const randOff = typeof ch._randOffset === 'number' ? ch._randOffset : 0;
    const chTxt = `${ch.title || ''} ${ch.tag || ''} ${ch.desc || ''}`;

    // 里程碑选校/入职或纯休养放松类
    if (ev.isMilestone || pathKey === 'health' || pathKey === 'entertain') {
      const rate = pathKey === 'health' || pathKey === 'entertain' ? 100 : (pathKey === 'exam' ? clamp(roundInt(45 + st.intellect * 0.42 + en * 0.14 + randOff), 32, 95) : 100);
      return {
        pathKey,
        pathLabel: prof.label,
        attrText: prof.attrText,
        successRate: rate,
        fixed: rate >= 100,
        energyCost: prof.energyCost,
        recentMode: prof.recentMode
      };
    }

    // 就医/康复类：按方案现实分化（特需专家高、普通门诊中高、硬扛低）
    if (pathKey === 'medical') {
      const famAssets = (s.origin && s.origin.familyAssets) || 0;
      const famBoost = famAssets >= 1000000 ? 6 : (famAssets >= 200000 ? 3 : 0);
      let base = 66 + st.health * 0.22 + famBoost + randOff;
      let attrText = '健康+家庭支持';
      if (/特需|专家|住院|彻底|名医/.test(chTxt)) {
        base = 76 + st.health * 0.20 + famBoost + randOff;
        attrText = s.age < 18 ? '父母家底+健康' : '医疗条件+健康';
      } else if (/硬扛|躲被窝|拖延|不管|忍着/.test(chTxt)) {
        base = 18 + st.health * 0.32 + randOff;
        attrText = '自身健康+体质';
      }
      return {
        pathKey,
        pathLabel: prof.label,
        attrText,
        successRate: clamp(roundInt(base), 18, 95),
        fixed: false,
        energyCost: -2,
        recentMode: 'relax'
      };
    }

    if (pathKey === 'money_fix') {
      const rate = clamp(roundInt(86 + randOff * 0.7), 78, 96);
      return {
        pathKey,
        pathLabel: prof.label,
        attrText: s.age < 16 ? '零花钱/父母家底' : '可用现金',
        successRate: rate,
        fixed: false,
        energyCost: -1,
        recentMode: ''
      };
    }

    if (pathKey === 'favor_fix') {
      const relKey = ch.favorRelKey || 'friends';
      const relObj = r[relKey] || r.friends || r.parents;
      const relScore = relObj ? relObj.score : 50;
      const rate = clamp(roundInt(28 + relScore * 0.50 + st.eq * 0.26 + (en - 50) * 0.10 + randOff), 32, 93);
      return {
        pathKey,
        pathLabel: prof.label,
        attrText: `${relObj ? relObj.role : '人脉'}(${relScore})+情商`,
        successRate: rate,
        fixed: false,
        energyCost: -2,
        recentMode: ''
      };
    }

    let score = 55;
    if (pathKey === 'exam') {
      score = st.intellect * 0.55 + en * 0.25 + st.mood * 0.20 + (ls.mode === 'exam_prep' ? 8 : 0) + (ls.mode === 'entertain' ? -6 : 0);
    } else if (pathKey === 'edu') {
      score = st.intellect * 0.45 + studyEff * 0.30 + en * 0.15 + st.eq * 0.10 + (ls.mode === 'exam_prep' ? 6 : (ls.mode === 'student' ? 3 : 0));
    } else if (pathKey === 'research') {
      score = st.intellect * 0.55 + en * 0.25 + st.mood * 0.20 + (ls.mode === 'research' ? 10 : 0);
    } else if (pathKey === 'career') {
      const bizScore = (r.biz_partner && r.biz_partner.unlocked) ? r.biz_partner.score : ((r.friends && r.friends.unlocked) ? r.friends.score : 50);
      score = st.eq * 0.35 + st.intellect * 0.30 + en * 0.20 + bizScore * 0.15 + (ls.mode === 'career' ? 6 : 0) + (ls.mode === 'entertain' ? -5 : 0);
    } else if (pathKey === 'business') {
      const bizScore = (r.biz_partner && r.biz_partner.unlocked) ? r.biz_partner.score : 50;
      score = st.eq * 0.30 + bizScore * 0.25 + st.intellect * 0.20 + en * 0.15 + st.charm * 0.10 + (ls.subTag === '疲累攻坚' ? -4 : (ls.mode === 'business' ? 6 : 0));
    } else if (pathKey === 'social') {
      const frScore = (r.friends && r.friends.unlocked) ? r.friends.score : 55;
      score = st.eq * 0.40 + st.charm * 0.35 + frScore * 0.25;
    }

    // 按选项本身风险与难度微调 + 每选项独立随机波动
    if (/冲刺|豪赌|搏|硬刚|强冲|高风险|压轴|暴击/.test(chTxt)) score -= 11;
    else if (/稳健|常规|顺其自然|保守|踏实|普通/.test(chTxt)) score += 9;

    if (en < 30) score -= 12;
    else if (en < 45) score -= 6;
    else if (en >= 80) score += 4;

    const rate = clamp(roundInt(24 + score * 0.72 + randOff), 22, 94);
    return {
      pathKey,
      pathLabel: prof.label,
      attrText: prof.attrText,
      successRate: rate,
      fixed: false,
      energyCost: prof.energyCost,
      recentMode: prof.recentMode
    };
  }

  function enrichQuarterEvent(s, ev) {
    if (!ev || !Array.isArray(ev.choices)) return ev;
    ensureV40State(s);
    const fullText = `${ev.badge || ''} ${ev.title || ''} ${ev.desc || ''}`;
    const isSevere = /破产|绝症|重病|癌|重伤|离世|去世|倒闭|倾家|牢狱|灾难/.test(fullText);
    const isTrouble = !ev.isMilestone && ev.tone !== 'good' && !isSevere && (
      ev.tone === 'bad' || /突发|意外|事故|风波|危机|冲突|纠纷|生病|麻烦|违约|欠款|罚款|投诉|裁员|挂科|吵架|受伤|压力|难题|爆痘|崴脚|漏水|追尾/.test(fullText)
    );

    // 6岁以下婴幼儿/小童不出现个人花钱消灾或请人帮忙（开销由父母承担）
    if (isTrouble && s.age >= 6 && ev.choices.length < 5 && !ev.choices.some(c => c._flexAdded)) {
      const isMinor = s.age < 16;
      const cashScale = isMinor
        ? clamp(roundInt(Math.max(600, s.finance.cash * 0.25)), 600, 3200)
        : clamp(roundInt(Math.max(5000, s.finance.cash * 0.045)), 5000, 55000);
      ev.choices.push({
        _flexAdded: true,
        pathType: 'money_fix',
        cost: isMinor ? 0 : cashScale,
        title: isMinor ? `请父母出钱兜底摆平` : `花钱消灾 · 破财免灾迅速摆平`,
        tag: isMinor ? `家底/零花-${fmtMoneyShort(cashScale)}` : `花钱-${fmtMoneyShort(cashScale)}`,
        desc: isMinor ? '零花钱不够时由父母家底兜底处理，但会消耗家庭积蓄与一点父母耐心。' : '能用钱解决的麻烦就不消耗身体与情绪，花钱找专业人士/兜底处理。',
        preview: isMinor ? `父母家底-${fmtMoneyShort(cashScale)} · 父母关系-2 · 心态+2` : `现金-${fmtMoneyShort(cashScale)} · 心态+2 · 精力-1`,
        run: (st) => {
          if (isMinor) {
            if (st.finance.cash >= cashScale) {
              st.finance.cash -= cashScale;
              return { tag: '花钱消灾', text: `你动用自己的零花钱 ${fmtMoney(cashScale)} 妥善摆平了麻烦！`, deltas: applyStatDelta(st, { mood: 2, energy: -1 }) };
            }
            const famDed = Math.min(st.origin.familyAssets || 0, cashScale);
            st.origin.familyAssets = Math.max(0, (st.origin.familyAssets || 0) - famDed);
            const rTxt = adjustRelation(st, 'parents', -2, '出事由父母出钱兜底');
            const stTxt = applyStatDelta(st, { mood: 2, energy: -1 });
            return { tag: '父母兜底', text: `父母掏出 ${fmtMoney(famDed)} 帮你把风波妥善摆平，家庭积蓄有所减少。`, deltas: [`父母家底-${fmtMoneyShort(famDed)}`, rTxt, stTxt].filter(Boolean).join(' · ') };
          }
          st.finance.cash -= cashScale;
          return {
            tag: '花钱消灾',
            text: `你果断掏出 ${fmtMoney(cashScale)} 妥善摆平了这场风波，省心省力保住了状态！`,
            deltas: applyStatDelta(st, { mood: 2, energy: -1 })
          };
        }
      });

      const r = s.relations;
      let helperKey = 'parents';
      if (s.age >= 18 && r.biz_partner && r.biz_partner.unlocked && /工作|职场|创业|生意|客户|项目|违约|投诉|裁员/.test(fullText)) helperKey = 'biz_partner';
      else if (r.bestie && r.bestie.unlocked && r.bestie.score >= 30) helperKey = 'bestie';
      else if (r.friends && r.friends.unlocked && r.friends.score >= 30) helperKey = 'friends';
      const helper = r[helperKey] || r.parents;
      if (helper && helper.unlocked && helper.score >= 22) {
        const relCost = 8;
        ev.choices.push({
          _flexAdded: true,
          pathType: 'favor_fix',
          favorRelKey: helperKey,
          title: `请${helper.role}（${helper.name}）出面帮忙化解`,
          tag: `${helper.role}关系-${relCost}`,
          desc: `欠下人情请${helper.role}帮忙斡旋兜底，省下现金与健康损耗，成功率取决于双方关系与情商。`,
          preview: `${helper.role}关系-${relCost} · 免破财 · 精力-2`,
          run: (st) => {
            const relTxt = adjustRelation(st, helperKey, -relCost, '关键时刻请对方帮忙欠下人情');
            const stTxt = applyStatDelta(st, { mood: 2, energy: -2 });
            return {
              tag: '人脉解围',
              text: `${helper.role}（${helper.name}）爽快出手帮你把麻烦压了下来，虽然欠了份人情，但省了大麻烦！`,
              deltas: [relTxt, stTxt].filter(Boolean).join(' · ')
            };
          }
        });
      }
    }

    // 为每个选项生成独立随机偏移并计算关联属性与实时成功率
    for (const ch of ev.choices) {
      if (typeof ch._randOffset !== 'number') ch._randOffset = randInt(-8, 9);
      ch._meta = calcChoiceMeta(s, ev, ch);
    }
    return ev;
  }

  function interactRelation(key, mode = 'chat') {
    if (!state || state.phase !== 'playing') return;
    ensureV40State(state);
    const rel = state.relations[key];
    if (!rel || !rel.unlocked) return;
    if (state.flags.relInteractUsed[key]) {
      return showToast(`本季度已与${rel.role}互动过，下季度再来吧`, 'error');
    }
    const treatCost = state.age < 18 ? 300 : (key === 'biz_partner' || key === 'inlaws' ? 3500 : 1200);
    const energyNeed = mode === 'treat' ? 2 : 3;
    if (mode === 'treat' && state.finance.cash < treatCost) {
      return showToast(`现金不足，需 ${fmtMoney(treatCost)}`, 'error');
    }
    if (!spendQuarterAP(state, 1, `陪伴${rel.role}`)) return;
    const beforeSnap = captureMetricsSnapshot(state);
    state.flags.relInteractUsed[key] = true;
    let gain = mode === 'treat' ? randInt(9, 14) : randInt(4, 7);
    if (state.stats.eq >= 70) gain += 2;
    if (mode === 'treat') state.finance.cash -= treatCost;
    const note = mode === 'treat' ? `请客走动送心意（-${fmtMoneyShort(treatCost)}）` : '真诚谈心联络感情';
    const relTxt = adjustRelation(state, key, gain, note);
    const stTxt = applyStatDelta(state, { energy: -energyNeed, mood: mode === 'treat' ? 3 : 2, eq: mode === 'treat' ? 1 : 0 });
    const afterSnap = captureMetricsSnapshot(state);
    state.flags.lastDelta = diffMetrics(beforeSnap, afterSnap, `维护${rel.role}关系`);
    addLog(state, '人际往来', `${mode === 'treat' ? '请客走动' : '约聊谈心'} · ${rel.role}(${rel.name})`, `你抽出1点精力陪伴${rel.name}深入交流，关系显著升温！`, [relTxt, stTxt, '精力-1点'].filter(Boolean).join(' · '));
    showToast(`${relTxt} · 消耗1点本季精力（余${state.daily.energy}/${state.daily.maxEnergy}）`, 'success');
    autoSave(state);
    render();
  }

  // =========================================================================
  // 5.2 v3.1 阶段变化快照与年度收支/成长全维度账本
  // =========================================================================
  function captureMetricsSnapshot(s) {
    if (!s) return null;
    ensureV22State(s);
    return {
      age: s.age,
      quarter: s.quarter,
      cash: s.finance.cash,
      netWorth: calcNetWorth(s),
      debt: getTotalDebt(s),
      health: s.stats.health,
      intellect: s.stats.intellect,
      eq: s.stats.eq,
      charm: s.stats.charm,
      mood: s.stats.mood,
      energy: s.stats.energy,
      height: s.body.height,
      weight: s.body.weight,
      looks: s.body.looks,
      fitScore: s.body.fitScore,
      exercise: typeof s.body.exercise === 'number' ? s.body.exercise : 50,
      diet: typeof s.body.diet === 'number' ? s.body.diet : 60,
      realizedInvest: s.finance.realizedInvestProfit || 0,
      lotterySpent: s.lottery ? (s.lottery.totalSpent || 0) : 0,
      lotteryWon: s.lottery ? (s.lottery.totalWon || 0) : 0
    };
  }

  function diffMetrics(before, after, label = '') {
    if (!before || !after) return null;
    return {
      label,
      cash: roundInt(after.cash - before.cash),
      netWorth: roundInt(after.netWorth - before.netWorth),
      debt: roundInt(after.debt - before.debt),
      health: roundInt(after.health - before.health),
      intellect: roundInt(after.intellect - before.intellect),
      eq: roundInt(after.eq - before.eq),
      charm: roundInt(after.charm - before.charm),
      mood: roundInt(after.mood - before.mood),
      energy: roundInt((after.energy || 75) - (before.energy || 75)),
      height: +((after.height - before.height).toFixed(1)),
      weight: +((after.weight - before.weight).toFixed(1)),
      looks: roundInt(after.looks - before.looks),
      fitScore: roundInt(after.fitScore - before.fitScore),
      exercise: roundInt((after.exercise ?? 50) - (before.exercise ?? 50)),
      diet: roundInt((after.diet ?? 60) - (before.diet ?? 60))
    };
  }

  function createYearLedger(s) {
    const snap = captureMetricsSnapshot(s);
    return {
      age: s.age,
      year: s.birthYear + s.age,
      startNW: snap.netWorth,
      startSnap: snap,
      income: 0,
      expense: 0,
      livingExpense: 0,
      loanPay: 0,
      fundFloat: 0,
      stockFloat: 0,
      projectFloat: 0,
      assetFloat: 0,
      choiceCashIn: 0,
      choiceCashOut: 0,
      startLogId: (s.logs && s.logs[0]) ? s.logs[0].id : null,
      choiceNotes: []
    };
  }

  function ensureYearLedger(s) {
    if (!s.flags) s.flags = {};
    if (!s.flags.yearAccum || !s.flags.yearAccum.startSnap) {
      s.flags.yearAccum = createYearLedger(s);
    }
    return s.flags.yearAccum;
  }

  function recordInstantDelta(s, beforeSnap, label) {
    if (!s || !beforeSnap) return;
    const afterSnap = captureMetricsSnapshot(s);
    s.flags.lastDelta = diffMetrics(beforeSnap, afterSnap, label);
  }

  function buildAnnualReport(s, ledger, prevAge, afterSnap) {
    const startSnap = ledger.startSnap || captureMetricsSnapshot(s);
    const delta = diffMetrics(startSnap, afterSnap, `第 ${prevAge} 岁整年变化`);
    const realizedDiff = roundInt((afterSnap.realizedInvest || 0) - (startSnap.realizedInvest || 0));
    const lotteryNet = roundInt(((afterSnap.lotteryWon || 0) - (startSnap.lotteryWon || 0)) - ((afterSnap.lotterySpent || 0) - (startSnap.lotterySpent || 0)));

    // 收集这一年新产生的全部日志（从 logs[0] 到 startLogId 之前）
    const yearLogs = [];
    for (const lg of (s.logs || [])) {
      if (ledger.startLogId && lg.id === ledger.startLogId) break;
      yearLogs.push(lg);
      if (yearLogs.length >= 60) break;
    }
    const majorYearLogs = yearLogs.filter(isMajorLog);
    const highlights = [];
    const seenTitle = new Set();
    for (const lg of majorYearLogs) {
      if (!seenTitle.has(lg.title) && highlights.length < 6) {
        seenTitle.add(lg.title);
        highlights.push({ tag: lg.tag, title: lg.title, text: lg.text, deltas: lg.deltas || '', quarter: lg.quarter, isMajor: true });
      }
    }
    for (const note of (ledger.choiceNotes || [])) {
      if (highlights.length >= 5) break;
      if (!seenTitle.has(note.title)) {
        seenTitle.add(note.title);
        highlights.push({ tag: note.tag || `Q${note.quarter}`, title: note.title, text: note.text, deltas: note.deltas || '', quarter: note.quarter, isMajor: false });
      }
    }

    const totalIncome = roundInt((ledger.income || 0) + (ledger.choiceCashIn || 0));
    const totalLiving = roundInt((ledger.livingExpense || 0) + (ledger.choiceCashOut || 0));

    return {
      age: prevAge,
      nextAge: s.age,
      year: s.birthYear + prevAge,
      income: totalIncome,
      expense: roundInt(totalLiving + (ledger.loanPay || 0)),
      livingExpense: totalLiving,
      loanPay: roundInt(ledger.loanPay || 0),
      realizedInvest: realizedDiff,
      fundFloat: roundInt(ledger.fundFloat || 0),
      stockFloat: roundInt(ledger.stockFloat || 0),
      projectFloat: roundInt(ledger.projectFloat || 0),
      assetFloat: roundInt(ledger.assetFloat || 0),
      lotteryNet,
      nwDiff: delta.netWorth,
      endCash: afterSnap.cash,
      netWorth: afterSnap.netWorth,
      delta,
      startHeight: startSnap.height,
      endHeight: afterSnap.height,
      startWeight: startSnap.weight,
      endWeight: afterSnap.weight,
      bodyShape: getBodyShape(s).label,
      highlights,
      partnerSummary: s.romance.partner ? {
        name: s.romance.partner.name, age: s.romance.partner.age,
        affection: s.romance.partner.affection, status: s.romance.status
      } : null,
      childrenSummary: (s.children || []).map(c => ({
        name: c.name, age: c.age, intellect: c.intellect, happiness: c.happiness,
        eduLevel: c.eduLevel, careerTitle: c.careerTitle
      })),
      parentsSummary: {
        fatherAlive: s.parents.fatherAlive, fatherAge: s.parents.fatherAge,
        motherAlive: s.parents.motherAlive, motherAge: s.parents.motherAge,
        relation: s.parents.relation
      }
    };
  }

  function getProVerifyFee(s) {
    const nw = Math.max(0, calcNetWorth(s));
    const base = s.age < 18 ? 15000 : 28000;
    const scaled = roundInt(nw * 0.018);
    return clamp(Math.max(base, scaled), base, 600000);
  }

  function stepMarketSession(s, isDailyPulse = false) {
    ensureV22State(s);
    const cyc = ECONOMY_CYCLES[s.economy] || ECONOMY_CYCLES.normal;
    const luckBoost = s.talents.reduce((sum, t) => sum + (t.effects.investLuck || 0), 0);
    const scale = isDailyPulse ? 0.55 : 1.0;

    // 1) 结算上期/昨日情报：打破死板套路，加入见光死、靴子落地、提前消化、游资将错就错等真实股市随机剧本！
    const fundShocks = {};
    const stockShocks = {};
    const settledNews = [];

    for (const item of (s.finance.marketIntel || [])) {
      const r = Math.random();
      let shock = 0;
      let outcomeTag = '';
      const dirSign = item.dir === 'bull' ? 1 : -1;

      if (item.isTrue) {
        if (r < 0.65) {
          // 如期兑现
          shock = dirSign * item.strength * rand(0.72, 1.25);
          outcomeTag = item.dir === 'bull' ? '✅ 真利好·兑现拉升' : '✅ 真利空·兑现下挫';
        } else if (r < 0.86) {
          // 利好见光死 / 利空靴子落地反涨
          shock = -dirSign * item.strength * rand(0.38, 0.72);
          outcomeTag = item.dir === 'bull' ? '⚡ 真消息·利好见光死' : '⚡ 真消息·利空出尽反涨';
        } else {
          // 市场提前消化
          shock = rand(-0.04, 0.045);
          outcomeTag = '〰️ 真消息·市场已消化';
        }
      } else {
        if (r < 0.63) {
          // 假消息证伪反转打脸
          shock = -dirSign * item.strength * rand(0.70, 1.22);
          outcomeTag = item.dir === 'bull' ? '🚫 假利好·诱多砸盘' : '🚫 假利空·洗盘暴拉';
        } else if (r < 0.84) {
          // 游资将错就错/恐慌惯性继续演绎
          shock = dirSign * item.strength * rand(0.45, 0.85);
          outcomeTag = item.dir === 'bull' ? '🤡 假消息·游资照炒拉升' : '🤡 假消息·恐慌惯性续跌';
        } else {
          // 公司火速辟谣，窄幅震荡
          shock = rand(-0.04, 0.04);
          outcomeTag = '〰️ 假消息·辟谣波澜不惊';
        }
      }

      if (isDailyPulse) shock *= 0.88;
      if (item.targetType === 'fund') {
        fundShocks[item.targetId] = (fundShocks[item.targetId] || 0) + shock;
      } else {
        stockShocks[item.targetId] = (stockShocks[item.targetId] || 0) + shock;
      }
      settledNews.push({
        day: item.day,
        targetType: item.targetType,
        targetId: item.targetId,
        targetName: item.targetName,
        dir: item.dir,
        headline: item.headline,
        isTrue: item.isTrue,
        outcomeTag,
        proMiss: item.status === 'verified_pro' && item.guessedTruth !== null && item.guessedTruth !== item.isTrue,
        actualShock: shock
      });
    }

    let investDelta = 0, divTotal = 0;
    for (const f of s.finance.funds) {
      const prevVal = f.shares * f.nav;
      const shock = fundShocks[f.id] || 0;
      const antiBonus = f.antiCycle && (s.economy === 'recession' || s.economy === 'stagflation') ? 0.045 * scale : 0;
      const ret = clamp(
        (f.baseYield + cyc.fundBias * f.beta) * scale + (Math.random() * 2 - 1) * f.vol * scale + luckBoost * 0.45 * scale + antiBonus + shock,
        -0.32, 0.42
      );
      f.nav = Math.max(0.25, +(f.nav * (1 + ret)).toFixed(3));
      f.lastChange = ret;
      f.history.push(f.nav);
      if (f.history.length > 20) f.history.shift();
      investDelta += f.shares * f.nav - prevVal;
      const sn = settledNews.find(x => x.targetType === 'fund' && x.targetId === f.id);
      if (sn) sn.finalPct = ret;
    }

    let sumStockRet = 0;
    for (const st of s.finance.stocks) {
      const prevVal = st.shares * st.price;
      const shock = stockShocks[st.id] || 0;
      const antiBonus = st.antiCycle && (s.economy === 'recession' || s.economy === 'stagflation') ? 0.055 * scale : 0;
      let extra = 0;
      if (st.id === 'st' && !shock && Math.random() < 0.12) {
        extra = Math.random() < 0.48 ? rand(0.28, 0.68) : -rand(0.24, 0.42);
      }
      const ret = clamp(
        cyc.stockBias * st.beta * scale + (Math.random() * 2 - 1) * st.vol * scale + extra + luckBoost * scale + antiBonus + shock,
        -0.46, 0.88
      );
      st.price = Math.max(1.2, +(st.price * (1 + ret)).toFixed(2));
      st.lastChange = ret;
      st.history.push(st.price);
      if (st.history.length > 20) st.history.shift();
      investDelta += st.shares * st.price - prevVal;
      sumStockRet += ret;
      if (!isDailyPulse && st.shares > 0 && st.div > 0) divTotal += roundInt(st.shares * st.price * st.div);
      const sn = settledNews.find(x => x.targetType === 'stock' && x.targetId === st.id);
      if (sn) sn.finalPct = ret;
    }

    // 记录复盘历史
    for (const sn of settledNews) {
      s.finance.intelHistory.unshift({
        day: sn.day,
        targetName: sn.targetName,
        dir: sn.dir,
        headline: sn.headline,
        isTrue: sn.isTrue,
        outcomeTag: sn.outcomeTag,
        proMiss: sn.proMiss,
        actualPct: typeof sn.finalPct === 'number' ? sn.finalPct : sn.actualShock
      });
    }
    if (s.finance.intelHistory.length > 16) s.finance.intelHistory.length = 16;

    // 更新大盘综合指数与情绪温度计
    const avgRet = s.finance.stocks.length ? (sumStockRet / s.finance.stocks.length) : 0;
    const idxRet = clamp(avgRet * 0.72, -0.12, 0.14);
    s.finance.marketIndex = Math.max(1200, +(s.finance.marketIndex * (1 + idxRet)).toFixed(2));
    s.finance.marketIndexChange = idxRet;
    s.finance.marketIndexHistory.push(s.finance.marketIndex);
    if (s.finance.marketIndexHistory.length > 20) s.finance.marketIndexHistory.shift();
    s.finance.marketSentiment = clamp(roundInt(s.finance.marketSentiment * 0.55 + (50 + idxRet * 420) * 0.45), 8, 96);

    // 进入下一交易日并推送全新财经快讯与小道消息
    s.finance.marketDay += 1;
    if (!isDailyPulse) s.finance.dailyPulseUsed = 0;
    s.finance.marketIntel = generateDailyIntel(s);

    return { investDelta, divTotal, idxRet, settledCount: settledNews.length };
  }

  function settleQuarterFinancesAndLife(s) {
    ensureV22State(s);
    const cyc = ECONOMY_CYCLES[s.economy];
    const bizBoost = s.talents.reduce((m, t) => m * (t.effects.bizMult || 1), 1);

    let income = 0, expense = 0;
    const detail = [];

    // 1) 工资 / 退休金 / 生活费
    if (s.career.isRetired) {
      income += s.career.quarterlyPension;
      detail.push(`养老金 +${fmtMoneyShort(s.career.quarterlyPension)}`);
    } else if (s.career.hasJob) {
      let sal = s.career.quarterlySalary;
      if (s.quarter === 4) {
        const bonusMult = s.career.trackId === 'tech' || s.career.trackId === 'pro' ? rand(0.5, 1.3) : rand(0.25, 0.7);
        const bonus = roundInt(sal * bonusMult * (0.7 + s.career.performance / 140));
        sal += bonus;
        detail.push(`含年终奖 +${fmtMoneyShort(sal)}`);
      } else {
        detail.push(`工资 +${fmtMoneyShort(sal)}`);
      }
      income += sal;
      s.career.socialQuarters += 1;
    } else if (s.age >= 18 && (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd')) {
      const aliveParent = s.parents.fatherAlive || s.parents.motherAlive;
      const allowance = aliveParent ? roundInt(s.origin.collegeAllowance * (s.stage === 'phd' ? 0.5 : 1)) : 0;
      const stipend = s.stage === 'phd' ? 9500 : (s.stage === 'grad' ? 3500 : 0);
      if (allowance + stipend > 0) {
        income += allowance + stipend;
        detail.push(`${stipend > 0 ? '补助生活费' : '父母生活费'} +${fmtMoneyShort(allowance + stipend)}`);
      }
    }

    // 2) 配偶收入
    if (s.romance.status === 'married' && s.romance.partner) {
      const p = s.romance.partner;
      const pInc = p.age >= 60 ? roundInt(p.quarterlyIncome * 0.6) : p.quarterlyIncome;
      income += pInc;
      detail.push(`伴侣收入 +${fmtMoneyShort(pInc)}`);
    }

    // 3) 活期 & 定期存款
    if (s.finance.demandDeposit > 0) {
      const interest = roundInt(s.finance.demandDeposit * (cyc.rate * 0.55) / 4);
      s.finance.demandDeposit += interest;
      if (interest > 0) detail.push(`活期息 +${fmtMoneyShort(interest)}`);
    }
    for (let i = s.finance.termDeposits.length - 1; i >= 0; i--) {
      const dep = s.finance.termDeposits[i];
      dep.quartersLeft -= 1;
      if (dep.quartersLeft <= 0) {
        const totalInterest = roundInt(dep.principal * dep.annualRate * (dep.totalQuarters / 4));
        s.finance.cash += dep.principal + totalInterest;
        detail.push(`定存到期 +${fmtMoneyShort(dep.principal + totalInterest)}`);
        addLog(s, '理财', `${dep.name}到期兑付`, `本金 ${fmtMoney(dep.principal)} 及利息 ${fmtMoney(totalInterest)} 已打入现金账户。`);
        s.finance.termDeposits.splice(i, 1);
      }
    }

    // 4) 基金与股票波动 + 情报兑现 + 股息
    const fundBefore = getFundValue(s), stockBefore = getStockValue(s);
    const mktRes = stepMarketSession(s, false);
    const investDelta = mktRes.investDelta;
    const fundFloat = roundInt(getFundValue(s) - fundBefore);
    const stockFloat = roundInt(getStockValue(s) - stockBefore);
    const divTotal = mktRes.divTotal;
    if (divTotal > 0) {
      income += divTotal;
      detail.push(`股息分红 +${fmtMoneyShort(divTotal)}`);
    }

    // 5) 实体产业（支持经营策略：薄利走量 / 稳健口碑 / 高端提价）
    const projBefore = getEntityValue(s) + getVentureValue(s);
    let entityNet = 0;
    for (const ent of s.finance.entities) {
      ent.quartersOwned += 1;
      const strat = ent.strategy || 'balanced';
      const stratRevMult = strat === 'premium' ? (s.economy === 'recession' ? 0.88 : 1.22) : (strat === 'low_margin' ? 1.14 : 1.0);
      const stratCostMult = strat === 'low_margin' ? 1.10 : (strat === 'premium' ? 1.06 : 1.0);
      const cycFactor = strat === 'low_margin' ? (0.5 + cyc.bizBias * 0.5) : cyc.bizBias;
      const rev = roundInt(ent.quarterlyRevenue * cycFactor * stratRevMult * rand(0.86, 1.18) * (1 + (s.stats.eq - 50) * 0.002) * bizBoost);
      const profit = rev - roundInt(ent.quarterlyCost * stratCostMult);
      entityNet += profit;
      ent.lastProfit = profit;
      ent.marketValue = Math.max(roundInt(ent.investCost * 0.35), roundInt(ent.marketValue * (1 + cyc.houseBias * 0.5 + (profit > 0 ? 0.012 : -0.025))));
    }
    if (entityNet !== 0) {
      if (entityNet > 0) income += entityNet; else expense += Math.abs(entityNet);
      detail.push(`实体 ${entityNet >= 0 ? '+' : ''}${fmtMoneyShort(entityNet)}`);
    }

    // 6) 创业公司（含营销推广破圈加成）
    let ventureNet = 0;
    for (const v of s.finance.ventures) {
      v.quartersActive += 1;
      const partnerBoost = (s.romance.partner && s.romance.partner.support >= 70) ? 1.1 : 1.0;
      const mbaBoost = hasItem(s, 'mba') ? 1.15 : 1.0;
      const mktBoost = 1 + (v.marketingBoost || 0) * 0.12;
      const skillMult = (0.75 + (s.stats.intellect + s.stats.eq) / 180) * bizBoost * partnerBoost * mbaBoost * mktBoost;
      let qProfit = roundInt(v.quarterlyProfit * cyc.bizBias * skillMult * rand(0.68, 1.38));
      if (v.stage >= 2 && v.quarterlyProfit < 0 && Math.random() < 0.38) {
        v.quarterlyProfit = Math.abs(v.quarterlyProfit) * 2.4;
        qProfit = roundInt(v.quarterlyProfit * skillMult);
        addLog(s, '创业', `「${v.name}」实现商业闭环盈利！`, '产品获客爆发，公司现金流正式由负转正，估值水涨船高！');
      }
      v.lastProfit = qProfit;
      if (qProfit >= 0) {
        ventureNet += roundInt(qProfit * (v.equity / 100));
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * (1 + rand(0.03, 0.14) * cyc.bizBias * mktBoost)));
      } else {
        ventureNet += qProfit;
        v.valuation = Math.max(roundInt(v.initCost * 0.2), roundInt(v.valuation * (v.stage >= 1 ? rand(0.95, 1.12) : rand(0.84, 1.02))));
      }
      if (v.marketingBoost > 0) v.marketingBoost = Math.max(0, +(v.marketingBoost - 0.35).toFixed(2));
      if (v.stage === 0 && v.quartersActive >= 3 && v.valuation > v.initCost * 1.4) v.stage = 1;
      if (v.stage === 1 && v.quartersActive >= 8 && v.valuation > v.initCost * 3.2) v.stage = 2;
      if (v.stage === 2 && v.valuation > v.initCost * 12) v.stage = 3;
    }
    const projectFloat = roundInt((getEntityValue(s) + getVentureValue(s)) - projBefore);
    if (ventureNet !== 0) {
      if (ventureNet > 0) income += ventureNet; else expense += Math.abs(ventureNet);
      detail.push(`创业 ${ventureNet >= 0 ? '+' : ''}${fmtMoneyShort(ventureNet)}`);
    }

    // 7) 房车估值、租金与保养
    const assetBefore = getHouseValue(s) + getCarValue(s);
    const houseDrift = cyc.houseBias + rand(-0.012, 0.014);
    s.finance.housePriceIndex = clamp(+(s.finance.housePriceIndex * (1 + houseDrift)).toFixed(4), 0.58, 3.6);
    let rentIncome = 0;
    for (const h of s.assets.houses) {
      h.currentValue = roundInt(h.currentValue * (1 + houseDrift));
      if (h.isRented) rentIncome += roundInt(h.currentValue * h.rentRate);
    }
    if (rentIncome > 0) { income += rentIncome; detail.push(`房租 +${fmtMoneyShort(rentIncome)}`); }

    let carUpkeep = 0;
    for (const c of s.assets.cars) {
      c.currentValue = Math.max(roundInt(c.purchasePrice * 0.12), roundInt(c.currentValue * 0.968));
      carUpkeep += c.quarterlyUpkeep;
    }
    const assetFloat = roundInt((getHouseValue(s) + getCarValue(s)) - assetBefore);
    if (carUpkeep > 0) { expense += carUpkeep; detail.push(`养车 -${fmtMoneyShort(carUpkeep)}`); }

    // 8) 贷款还款
    let loanPay = 0;
    for (let i = s.finance.loans.length - 1; i >= 0; i--) {
      const loan = s.finance.loans[i];
      const interest = roundInt(loan.remaining * loan.annualRate / 4);
      const pay = Math.min(loan.remaining + interest, loan.quarterlyPayment);
      loan.remaining = Math.max(0, loan.remaining - Math.max(0, pay - interest));
      loan.quartersLeft = Math.max(0, loan.quartersLeft - 1);
      loanPay += pay;
      if (loan.remaining <= 10 || loan.quartersLeft <= 0) {
        if (loan.remaining > 10) loanPay += loan.remaining;
        s.creditScore = clamp(s.creditScore + 8, 300, 850);
        addLog(s, '债务', `${loan.name}已还清`, `无债一身轻！个人信用分提升至 ${s.creditScore}。`);
        s.finance.loans.splice(i, 1);
      }
    }
    if (loanPay > 0) { expense += loanPay; detail.push(`还贷 -${fmtMoneyShort(loanPay)}`); }

    // 9) 生活开销
    let livingCost = 0;
    if (s.age >= 18) {
      const hasPrimaryHouse = s.assets.houses.some(h => !h.isRented);
      const baseLiving = (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd')
        ? 3600 : (hasPrimaryHouse ? 5500 : 10800);
      let mult = s.city.livingMult;
      if (hasTalent(s, 'frugal_master')) mult *= 0.88;
      if (s.romance.status === 'married' && s.romance.partner) {
        mult *= s.romance.partner.personalityKey === 'frugal' ? 1.15 : 1.32;
      }
      livingCost = roundInt(baseLiving * mult);
      expense += livingCost;
      detail.push(`生活${hasPrimaryHouse ? '' : '房租'} -${fmtMoneyShort(livingCost)}`);
    }

    // 10) 子女养育与养老反哺
    let childCost = 0, childGift = 0;
    for (const c of s.children) {
      if (c.age < 22) {
        const styleCost = c.eduStyle === 'elite' ? 16500 : (c.eduStyle === 'cram' ? 7200 : 2800);
        const ageMult = c.age < 3 ? 1.15 : (c.age >= 18 ? 1.35 : 1.0);
        const grandparentHelp = (c.age < 6 && (s.parents.fatherAlive || s.parents.motherAlive)) ? 0.78 : 1.0;
        const cost = roundInt(styleCost * ageMult * s.city.livingMult * 0.72 * grandparentHelp);
        c.quarterlyCost = cost;
        childCost += cost;
      } else {
        c.quarterlyCost = 0;
        if (s.age >= 58 && c.bond >= 62 && c.annualIncome > 0) {
          childGift += roundInt((c.annualIncome / 4) * (c.bond >= 85 ? 0.14 : 0.08));
        } else if (c.annualIncome <= 30000 && c.bond < 50 && Math.random() < 0.25) {
          const ask = roundInt(rand(3000, 12000));
          childCost += ask;
          addLog(s, '子女', `${c.name}向你要钱周转`, `孩子工作不太顺心，找你周转了 ${fmtMoney(ask)}。`);
        }
      }
    }
    if (childCost > 0) { expense += childCost; detail.push(`养娃 -${fmtMoneyShort(childCost)}`); }
    if (childGift > 0) { income += childGift; detail.push(`子女孝敬 +${fmtMoneyShort(childGift)}`); }

    // 汇总现金流
    s.finance.cash = roundInt(s.finance.cash + income - expense);
    s.finance.lastQuarterCashflow = {
      income, expense,
      livingExpense: roundInt(carUpkeep + livingCost + childCost + (entityNet < 0 ? Math.abs(entityNet) : 0) + (ventureNet < 0 ? Math.abs(ventureNet) : 0)),
      loanPay,
      investDelta: roundInt(investDelta),
      fundFloat, stockFloat, projectFloat, assetFloat,
      detail
    };

    // 现金穿仓自动救急
    if (s.finance.cash < 0) {
      const deficit = Math.abs(s.finance.cash);
      if (s.finance.demandDeposit >= deficit) {
        s.finance.demandDeposit -= deficit;
        s.finance.cash = 0;
      } else {
        if (s.finance.demandDeposit > 0) {
          s.finance.cash += s.finance.demandDeposit;
          s.finance.demandDeposit = 0;
        }
        if (s.finance.cash < -2000 && s.age >= 18) {
          const need = Math.ceil(Math.abs(s.finance.cash) / 5000) * 5000 + 5000;
          s.finance.cash += need;
          s.finance.loans.push({
            id: uid(), name: '紧急信用透支贷', type: 'consumer', principal: need, remaining: need,
            annualRate: 0.12, quarterlyPayment: roundInt(need / 8 * 1.12), quartersLeft: 8, totalQuarters: 8
          });
          s.creditScore = clamp(s.creditScore - 18, 300, 850);
          s.stats.mood = clamp(s.stats.mood - 5, 0, 100);
          addLog(s, '财务预警', '现金流告急·自动周转贷', `账面现金不足，被迫借入 ${fmtMoney(need)}（年化12%），建议及时变现部分资产！`);
        }
      }
    }

    // 伴侣日常与衰老
    if (s.romance.partner) {
      const p = s.romance.partner;
      if (s.romance.status === 'dating') s.romance.datingQuarters += 1;
      if (s.romance.status === 'married') {
        s.romance.marriedQuarters += 1;
        const per = PARTNER_PERSONALITIES.find(x => x.key === p.personalityKey) || PARTNER_PERSONALITIES[0];
        s.stats.mood = clamp(roundInt(s.stats.mood + per.moodPerQ * 0.5), 0, 100);
        if (Math.random() < per.conflictChance) {
          p.affection = clamp(p.affection - randInt(3, 7), 0, 100);
          s.stats.mood = clamp(s.stats.mood - 3, 0, 100);
          addLog(s, '家庭', `与${p.name}发生小摩擦`, `因为琐事和观念分歧拌了几句嘴（${p.personality}），记得多约会沟通。`);
        }
        if (s.quarter === 4 && p.age < 55) p.quarterlyIncome = roundInt(p.quarterlyIncome * rand(1.01, 1.05));
        if (p.age >= 68) {
          p.health = clamp(p.health - randInt(0, 3), 0, 100);
          if (p.health <= 0) {
            s.romance.status = 'widowed';
            s.stats.mood = clamp(s.stats.mood - 22, 0, 100);
            addLog(s, '生离死别', `爱人${p.name}安详离世`, `相伴走过${Math.floor(s.romance.marriedQuarters / 4)}载春秋，${p.name}在${p.age}岁走完了人生旅程。`);
            s.romance.partner = null;
          }
        }
      }
    }

    // 自住房幸福加成
    const primaryHouse = s.assets.houses.find(h => !h.isRented);
    if (primaryHouse && s.quarter === 1) {
      s.stats.mood = clamp(s.stats.mood + Math.ceil(primaryHouse.moodBonus * 0.35), 0, 100);
    }

    // 健康与衰老演化
    if (s.age < 22) {
      if (s.stats.health < 45) s.stats.health = clamp(s.stats.health + 2, 18, 100);
      if (s.stats.mood < 25) s.stats.mood = clamp(s.stats.mood + 2, 12, 100);
    } else if (s.age >= 45 && s.quarter === 4) {
      let decay = s.age >= 85 ? randInt(3, 6) : (s.age >= 72 ? randInt(2, 4) : (s.age >= 60 ? randInt(1, 3) : 1));
      if (hasTalent(s, 'iron_body') || hasTalent(s, 'old_money_luck')) decay = Math.max(0, Math.round(decay * 0.68));
      if (hasItem(s, 'elder_vip') && s.age >= 60) decay = Math.max(0, decay - 2);
      if (s.stats.mood >= 75) decay = Math.max(0, decay - 1);
      if (s.stats.mood < 25) decay += 2;
      s.stats.health = clamp(s.stats.health - decay, 0, 100);
    }
    if (s.age >= 22 && s.stats.mood < 18) s.stats.health = clamp(s.stats.health - 2, 0, 100);
    if (s.flags && s.flags.fateCooldown > 0) s.flags.fateCooldown -= 1;
    evolveBodyQuarter(s);

    // v4.0 精力、当前状态与人际关系季度联动
    ensureV40State(s);
    const ls = computeLifeStatus(s);
    let enDelta = ls ? ls.energyDelta : 0;
    if (s.body && s.body.fitScore >= 65) enDelta += 2;
    if (s.age >= 65) enDelta -= 1;
    s.stats.energy = clamp(roundInt((s.stats.energy || 75) + enDelta), 5, 100);
    if (s.stats.energy < 20) {
      s.stats.health = clamp(s.stats.health - 2, 0, 100);
      s.stats.mood = clamp(s.stats.mood - 3, 0, 100);
    } else if (s.stats.energy >= 82) {
      s.stats.mood = clamp(s.stats.mood + 1, 0, 100);
    }
    const bizTotal = (entityNet || 0) + (ventureNet || 0);
    if (bizTotal >= 20000) adjustRelation(s, 'biz_partner', 2, '生意盈利分红丰厚，合作默契升温');
    else if (bizTotal <= -15000) adjustRelation(s, 'biz_partner', -3, '生意出现亏损，合伙人略有担忧');
    if (s.romance && s.romance.status === 'married' && s.romance.partner) {
      if (s.romance.partner.affection >= 75 && s.quarter === 1) adjustRelation(s, 'inlaws', 2, '过年走亲戚其乐融融');
      else if (s.romance.partner.affection < 35) adjustRelation(s, 'inlaws', -2, '夫妻拌嘴波及两家关系');
    }
    // v5.0/v5.4 保姆工资结算与照料加成（最多2位，兼顾家常热饭）
    if (Array.isArray(s.nannies) && s.nannies.length > 0) {
      for (const n of s.nannies) {
        const pay = n.qSalary || 12000;
        if (s.finance.cash >= pay) {
          s.finance.cash -= pay;
          expense += pay;
          detail.push(`保姆${n.name} -${fmtMoneyShort(pay)}`);
          s.stats.energy = clamp(roundInt((s.stats.energy || 75) + 4), 5, STAT_CAPS.energy);
          if (s.body && (s.body.diet ?? 60) < 78) s.body.diet = clamp(roundInt((s.body.diet ?? 60) + 2), 5, 78);
          if (s.parents && (s.parents.fatherAlive || s.parents.motherAlive)) {
            s.parents.health = clamp((s.parents.health || 70) + 1, 0, 100);
          }
          if (Math.random() < 0.05) {
            const evR = Math.random();
            if (evR < 0.45 && n.quality >= 75) {
              s.stats.health = clamp(s.stats.health + 2, 0, STAT_CAPS.health);
              addLog(s, '保姆动态', `保姆${n.name}细心发现隐患`, '及时提醒家人体检调理，家里安心不少！');
            } else if (evR < 0.8) {
              s.stats.mood = clamp(s.stats.mood - 2, 0, STAT_CAPS.mood);
              addLog(s, '保姆动态', `保姆${n.name}临时请假回家`, '家里手忙脚乱了几天，好在很快恢复正常。');
            } else {
              const fixCost = Math.min(s.finance.cash, 3000);
              s.finance.cash -= fixCost;
              addLog(s, '保姆动态', `保姆${n.name}误操作损坏家电`, `自掏腰包维修花费 ${fmtMoney(fixCost)}。`);
            }
          }
        }
      }
    }

    // v5.4 私人厨师上门做饭结算（大幅提升饮食健康度，护体防慢病）
    if (s.privateChef) {
      const chef = s.privateChef;
      const pay = chef.qSalary || 18000;
      if (s.finance.cash >= pay) {
        s.finance.cash -= pay;
        expense += pay;
        detail.push(`私厨${chef.name} -${fmtMoneyShort(pay)}`);
        if (s.body) s.body.diet = clamp(roundInt((s.body.diet ?? 60) + 8), 5, 94);
        s.stats.health = clamp(s.stats.health + 1, 0, STAT_CAPS.health);
        s.stats.energy = clamp(roundInt((s.stats.energy || 75) + 3), 5, STAT_CAPS.energy);
        s.stats.mood = clamp(s.stats.mood + 2, 0, STAT_CAPS.mood);
        if (s.parents && (s.parents.fatherAlive || s.parents.motherAlive) && s.parents.livingWith) {
          s.parents.health = clamp((s.parents.health || 70) + 2, 0, 100);
        }
        if (Math.random() < 0.06) {
          if (Math.random() < 0.65) {
            s.stats.mood = clamp(s.stats.mood + 3, 0, STAT_CAPS.mood);
            addLog(s, '私厨动态', `私厨${chef.name}研发低脂养生私房菜`, '少油高蛋白味道堪比黑珍珠，全家赞不绝口！');
          } else {
            const extra = Math.min(s.finance.cash, 2500);
            s.finance.cash -= extra;
            addLog(s, '私厨动态', `应季有机食材采购小幅涨价`, `私厨${chef.name}坚持精选有机食材，本季多支出 ${fmtMoney(extra)}。`);
          }
        }
      } else {
        addLog(s, '私厨离任', `现金不足，暂停聘请私厨${chef.name}`, `账户余额不足支付季度薪酬 ${fmtMoney(pay)}，已体面解约。`);
        s.privateChef = null;
      }
    }

    // v5.5 接手打理父母家庭资产的季度稳健生息
    if (s.parents && s.parents.assetsHandedOver && (s.parents.fatherAlive || s.parents.motherAlive) && (s.origin.familyAssets || 0) >= 10000) {
      const rate = 0.008 + clamp(((s.stats.intellect || 50) - 45) * 0.00025, 0, 0.012);
      const gain = roundInt(s.origin.familyAssets * rate);
      if (gain > 0) s.origin.familyAssets += gain;
    }

    // 父母同住照应与摩擦
    if (s.parents && s.parents.livingWith && (s.parents.fatherAlive || s.parents.motherAlive)) {
      if (s.children && s.children.length > 0) {
        s.stats.energy = clamp(roundInt((s.stats.energy || 75) + 3), 5, STAT_CAPS.energy);
      }
      if (Math.random() < 0.06) {
        s.parents.relation = clamp(s.parents.relation - 3, 0, 100);
        s.stats.mood = clamp(s.stats.mood - 2, 0, STAT_CAPS.mood);
        addLog(s, '家庭日常', '同住观念小摩擦', '两代人在育儿和作息上意见不合，多沟通体谅吧。');
      }
    }

    // v4.1 幼儿园起（3-21岁在校期间）按家庭条件与父母关系发放季度零花钱/生活费
    if (s.age >= 3 && s.age <= 21 && !(s.career && s.career.hasJob) && (s.parents.fatherAlive || s.parents.motherAlive)) {
      const originMultMap = { rural: 0.55, worker: 0.85, middle: 1.35, scholar: 1.45, merchant: 2.3, tycoon: 3.8 };
      const om = originMultMap[s.origin.key] || 1.0;
      const relMult = clamp(0.55 + ((s.parents.relation || 70) / 100) * 0.75, 0.5, 1.35);
      let baseAllow = 120;
      if (s.age >= 18) baseAllow = 4200;
      else if (s.age >= 15) baseAllow = 1200;
      else if (s.age >= 12) baseAllow = 650;
      else if (s.age >= 6) baseAllow = 280;
      const allow = roundInt(baseAllow * om * relMult);
      if (allow > 0) {
        const famAvail = s.origin.familyAssets || 0;
        const actualAllow = famAvail > 0 ? Math.min(allow, Math.max(80, roundInt(famAvail * 0.08))) : roundInt(allow * 0.4);
        s.finance.cash += actualAllow;
        if (famAvail > 0) s.origin.familyAssets = Math.max(0, famAvail - actualAllow);
      }
    }

    s.flags.relInteractUsed = {};
    s.flags.statusQuarters = (s.flags.statusQuarters || 1) + 1;
    if ((s.flags.recentActionRemain || 0) > 1) {
      s.flags.recentActionRemain -= 1;
    } else {
      s.flags.recentActionRemain = 0;
      s.flags.recentActionMode = '';
    }
    syncRelations(s);
    computeLifeStatus(s);
  }

  function advanceAnnualAging(s) {
    s.age += 1;

    // v5.1 父母性格与教育方式在 1-21 岁成长期间持续影响进步与受阻
    if (s.age >= 1 && s.age <= 21 && s.parents && (s.parents.fatherAlive || s.parents.motherAlive)) {
      const fx = {};
      let studyDelta = 0;
      let relDelta = 0;
      const srcs = [];
      if (s.parents.fatherAlive && s.parents.fatherTrait) srcs.push(s.parents.fatherTrait);
      if (s.parents.motherAlive && s.parents.motherTrait) srcs.push(s.parents.motherTrait);
      if (s.parents.parentingStyle) srcs.push(s.parents.parentingStyle);
      for (const src of srcs) {
        const ef = src.effects || {};
        for (const k of ['health', 'intellect', 'eq', 'charm', 'mood']) {
          if (ef[k]) fx[k] = (fx[k] || 0) + ef[k];
        }
        if (ef.studyEffort) studyDelta += ef.studyEffort;
        if (ef.relation) relDelta += ef.relation;
      }
      // 适度缩放每年影响，避免单一因素拉爆属性
      const scaled = {};
      for (const [k, v] of Object.entries(fx)) {
        const sv = clamp(Math.round(v * 0.5), -3, 3);
        if (sv) scaled[k] = sv;
      }
      const stTxt = applyStatDelta(s, scaled);
      if (studyDelta && s.education) {
        s.education.studyEffort = clamp(s.education.studyEffort + clamp(Math.round(studyDelta * 0.6), -4, 4), 0, 100);
      }
      if (relDelta) s.parents.relation = clamp(s.parents.relation + clamp(Math.round(relDelta * 0.6), -3, 3), 0, 100);
      if (s.age % 3 === 0 && s.parents.parentingStyle) {
        const ps = s.parents.parentingStyle;
        const ft = s.parents.fatherTrait ? s.parents.fatherTrait.name : '';
        const mt = s.parents.motherTrait ? s.parents.motherTrait.name : '';
        addLog(s, '家庭教养', `${ps.name}的影响`, `父(${ft})与母(${mt})的处事方式持续塑造着你的成长轨迹。`, stTxt);
      }
    }

    // 父母随机疾病、衰老与离世（50+即有随机疾病，58+随健康与年龄存在随机离世概率）
    if (s.parents.fatherAlive) s.parents.fatherAge += 1;
    if (s.parents.motherAlive) s.parents.motherAge += 1;
    const maxPAge = Math.max(s.parents.fatherAlive ? s.parents.fatherAge : 0, s.parents.motherAlive ? s.parents.motherAge : 0);
    if ((s.parents.fatherAlive || s.parents.motherAlive) && maxPAge >= 50) {
      const pDecay = maxPAge >= 75 ? randInt(3, 6) : (maxPAge >= 62 ? randInt(1, 4) : (Math.random() < 0.4 ? 1 : 0));
      s.parents.health = clamp((s.parents.health || 75) - pDecay, 5, 100);
      // 随机父母突发疾病住院
      if (Math.random() < (maxPAge >= 68 ? 0.12 : 0.05)) {
        const medFee = roundInt(rand(6000, 28000));
        const famPay = Math.min(s.origin.familyAssets || 0, roundInt(medFee * 0.6));
        s.origin.familyAssets = Math.max(0, (s.origin.familyAssets || 0) - famPay);
        const selfPay = s.age >= 18 ? Math.min(Math.max(0, s.finance.cash), medFee - famPay) : 0;
        if (selfPay > 0) s.finance.cash -= selfPay;
        s.parents.health = clamp(s.parents.health - randInt(5, 11), 5, 100);
        addLog(s, '家庭疾病', '父母突发疾病住院治疗', `二老身体亮红灯住院调养，家庭合计支出 ${fmtMoney(famPay + selfPay)}，记得常探望。`, `父母健康- · 支出${fmtMoneyShort(famPay + selfPay)}`);
      }
      const pHealthFactor = s.parents.health < 35 ? 0.045 : (s.parents.health < 55 ? 0.015 : 0);
      const fDeathProb = s.parents.fatherAge >= 92 ? 0.65 : (s.parents.fatherAge >= 58 ? Math.max(0.004, (s.parents.fatherAge - 58) * 0.0045 + pHealthFactor) : 0);
      const mDeathProb = s.parents.motherAge >= 94 ? 0.65 : (s.parents.motherAge >= 58 ? Math.max(0.003, (s.parents.motherAge - 58) * 0.004 + pHealthFactor) : 0);
      if (s.parents.fatherAlive && Math.random() < fDeathProb) {
        s.parents.fatherAlive = false;
        s.stats.mood = clamp(s.stats.mood - 12, 0, STAT_CAPS.mood);
        addLog(s, '生离死别', `父亲因病离世（享年${s.parents.fatherAge}岁）`, '子欲养而亲不待，你强忍悲痛操办了父亲后事。');
      }
      if (s.parents.motherAlive && Math.random() < mDeathProb) {
        s.parents.motherAlive = false;
        s.stats.mood = clamp(s.stats.mood - 12, 0, STAT_CAPS.mood);
        addLog(s, '生离死别', `母亲安详辞世（享年${s.parents.motherAge}岁）`, '母亲永远离开了你，留给你一生最温暖的记忆。');
      }
      if (!s.parents.fatherAlive && !s.parents.motherAlive && !s.parents.inherited) {
        s.parents.inherited = true;
        const inherit = roundInt((s.origin.familyAssets || 0) * rand(0.45, 0.85));
        s.finance.cash += inherit;
        addLog(s, '继承', `继承父母遗产 ${fmtMoney(inherit)}`, '父母省吃俭用留下的房产与积蓄全部交到了你手上。');
      }
    }

    // 伴侣随机疾病与生死演化（40+偶发疾病，55+存在随机离世概率）
    if (s.romance.partner) {
      const p = s.romance.partner;
      p.age += 1;
      if (typeof p.health !== 'number') p.health = 82;
      if (p.age >= 40 && Math.random() < (p.age >= 60 ? 0.11 : 0.04)) {
        const fee = roundInt(rand(4000, 22000));
        if (s.finance.cash >= fee) s.finance.cash -= fee;
        p.health = clamp(p.health - randInt(5, 12), 5, 100);
        p.affection = clamp(p.affection + 4, 0, 100);
        addLog(s, '伴侣健康', `伴侣${p.name}生病住院调养`, `你悉心照料并支付医疗费 ${fmtMoney(fee)}，感情更深但对方身体有所损耗。`);
      }
      if (p.age >= 55) {
        p.health = clamp(p.health - randInt(1, 3), 0, 100);
        const pMort = p.age >= 90 ? 0.5 : Math.max(0.003, (p.age - 55) * 0.004 + (p.health < 35 ? 0.05 : 0));
        if (p.health <= 0 || Math.random() < pMort) {
          s.romance.status = 'widowed';
          s.stats.mood = clamp(s.stats.mood - 20, 0, STAT_CAPS.mood);
          addLog(s, '生离死别', `伴侣${p.name}因病离世（享年${p.age}岁）`, `相伴走过${Math.max(1, Math.floor((s.romance.marriedQuarters || 4) / 4))}载春秋，${p.name}永远留在你的记忆里。`);
          s.romance.partner = null;
        }
      }
    }

    // 自己随机疾病与自然寿命风险（与健康、锻炼、饮食深度挂钩，非固定活到100岁）
    if (s.age >= 18) {
      const semiFactor = (s.career && s.career.semiRetired) ? 0.62 : 1.0;
      const exVal = s.body && typeof s.body.exercise === 'number' ? s.body.exercise : 50;
      const dietVal = s.body && typeof s.body.diet === 'number' ? s.body.diet : 60;
      const lifeScore = (exVal + dietVal) / 2;
      const lifeMult = lifeScore >= 72 ? 0.58 : (lifeScore >= 52 ? 0.95 : (lifeScore >= 35 ? 1.18 : 1.38));
      const baseIll = (s.age >= 60 ? 0.105 : (s.age >= 40 ? 0.052 : 0.024)) + (s.stats.health < 45 ? 0.055 : (s.stats.health >= 78 ? -0.015 : 0));
      const illProb = clamp(baseIll * semiFactor * lifeMult, 0.006, 0.42);
      if (Math.random() < illProb) {
        const severeProb = clamp(0.22 * lifeMult + (s.stats.health < 40 ? 0.12 : 0), 0.08, 0.55);
        const severe = s.age >= 48 && Math.random() < severeProb;
        const cost = severe ? roundInt(rand(18000, 75000)) : roundInt(rand(2500, 12000));
        if (s.finance.cash >= cost) s.finance.cash -= cost;
        const hLoss = severe ? randInt(10, 18) : randInt(4, 8);
        s.stats.health = clamp(s.stats.health - hLoss, severe ? 0 : 5, STAT_CAPS.health);
        s.stats.mood = clamp(s.stats.mood - (severe ? 8 : 3), 0, STAT_CAPS.mood);
        const habitTip = (exVal < 40 || dietVal < 40) ? `（当前锻炼${exVal}/饮食${dietVal}偏低，医生强烈建议加强运动与健康饮食）` : '';
        addLog(s, severe ? '重疾预警' : '突发疾病', severe ? '突发重疾入院抢救' : '身体不适就医调理',
          severe ? `突如其来的重病让你在鬼门关走了一遭，医疗费 ${fmtMoney(cost)}，健康大跌！${habitTip}` : `急病就医花费 ${fmtMoney(cost)}，医生叮嘱规律作息。${habitTip}`,
          `健康-${hLoss} · -${fmtMoneyShort(cost)}`);
      }
      if (s.age >= 62) {
        const baseMort = (s.age - 62) * 0.0036 + (s.stats.health < 35 ? 0.052 : (s.stats.health < 55 ? 0.016 : (s.stats.health >= 78 ? -0.01 : 0)));
        const mortProb = Math.max(0, baseMort) * (hasItem(s, 'elder_vip') ? 0.65 : 1.0) * semiFactor * lifeMult;
        if (Math.random() < mortProb) {
          s.stats.health = 0;
        }
      }
    }

    if (s.career.hasJob && !s.career.isRetired) {
      s.career.yearsWorked += 1;
      if (s.career.performance >= 68 && Math.random() < 0.45) {
        s.career.quarterlySalary = roundInt(s.career.quarterlySalary * rand(1.03, 1.08));
      }
    }

    // 子女成长、随机疾病与升学成家
    const schoolBonus = getSchoolHouseBonus(s);
    const partnerEduBoost = (s.romance.partner && s.romance.partner.support >= 72) ? 1 : 0;
    for (let ci = s.children.length - 1; ci >= 0; ci--) {
      const c = s.children[ci];
      c.age += 1;
      // 孩子随机生病/极低概率重大健康意外
      if (Math.random() < 0.055) {
        const fee = roundInt(rand(1500, 9000));
        if (s.finance.cash >= fee) s.finance.cash -= fee;
        c.health = clamp((c.health || 80) - randInt(4, 10), 10, 100);
        addLog(s, '子女健康', `${c.name}突发疾病就医`, `带${c.name}去医院检查治疗花费 ${fmtMoney(fee)}，虚惊一场。`);
      } else if (c.health < 35 && Math.random() < 0.008) {
        s.children.splice(ci, 1);
        s.stats.mood = clamp(s.stats.mood - 25, 0, STAT_CAPS.mood);
        addLog(s, '生离死别', `痛失爱子/爱女「${c.name}」`, `命运无常，${c.name}因重疾不幸早逝（${c.age}岁），成为你一生难以磨灭的伤痛。`);
        continue;
      } else {
        c.health = clamp((c.health || 80) + 1, 10, 100);
      }
      const eduGain = (c.eduStyle === 'elite' ? randInt(4, 7) : (c.eduStyle === 'cram' ? randInt(2, 5) : randInt(1, 3))) + partnerEduBoost;
      const moodShift = c.eduStyle === 'elite' ? -1 : (c.eduStyle === 'normal' ? 2 : 0);
      if (c.age <= 18) {
        c.intellect = clamp(c.intellect + eduGain + (schoolBonus >= 15 ? 2 : 0), 20, 100);
        c.happiness = clamp(c.happiness + moodShift, 20, 100);
        // 8-17岁若长期疏于陪伴或压力偏大，孩子方向可能偏离，需要家长及时引导纠偏
        if (c.age >= 8 && c.age <= 17 && (c.bond < 68 || c.happiness < 55) && Math.random() < 0.28) {
          const driftPool = c.age >= 13 ? ['青春叛逆', '沉迷屏幕', '略显贪玩'] : ['略显贪玩', '沉迷屏幕'];
          c.direction = pick(driftPool);
          addLog(s, '子女成长', `${c.name}近期出现「${c.direction}」苗头`, '老师提醒多抽空陪伴谈心、立规矩或带孩子户外运动，帮孩子走回正轨！');
        }
      }
      if (c.age === 3) c.eduLevel = c.eduStyle === 'elite' ? '双语国际幼儿园' : '公立幼儿园';
      if (c.age === 6) c.eduLevel = schoolBonus >= 15 ? '市重点学区小学' : (c.eduStyle === 'elite' ? '私立双语小学' : '片区小学');
      if (c.age === 12) c.eduLevel = (c.intellect + schoolBonus >= 82) ? '重点实验初中' : '普通初中';
      if (c.age === 15) {
        const hsScore = c.intellect + schoolBonus * 0.6 + randInt(-6, 8);
        c.eduLevel = hsScore >= 80 ? '省重点高中' : (hsScore >= 60 ? '普通高中' : '职业中专');
        addLog(s, '子女升学', `${c.name}中考考入「${c.eduLevel}」`, hsScore >= 80 ? '孩子成绩拔尖，全家人倍感欣慰！' : '平稳升学，继续加油。');
      }
      if (c.age === 18) {
        const gk = clamp(Math.round(350 + c.intellect * 3.4 + schoolBonus * 1.8 + randInt(-28, 32)), 260, 725);
        if (gk >= 665) c.eduLevel = '清北C9名校';
        else if (gk >= 625) c.eduLevel = '985重点大学';
        else if (gk >= 585) c.eduLevel = '211双一流大学';
        else if (gk >= 530) c.eduLevel = '省属一本大学';
        else if (gk >= 460) c.eduLevel = '普通本科院校';
        else c.eduLevel = '高职专科院校';
        addLog(s, '子女高考', `${c.name}高考 ${gk} 分，录取「${c.eduLevel}」！`,
          gk >= 625 ? '光耀门楣！亲戚群红包发到手软，学区房和心血全值了！' : '金榜题名，孩子迈入人生新篇章。');
        if (gk >= 625) s.stats.mood = clamp(s.stats.mood + 10, 0, 100);
      }
      if (c.age === 22) {
        const rankMult = c.eduLevel.includes('清北') ? 2.6 : (c.eduLevel.includes('985') ? 2.0 : (c.eduLevel.includes('211') ? 1.5 : (c.eduLevel.includes('本科') || c.eduLevel.includes('一本') ? 1.15 : 0.8)));
        const titles = rankMult >= 1.8 ? ['大厂AI研发', '投行分析师', '高校读研深造', '三甲医院医师'] : ['企业产品经理', '国企工程师', '中小学教师', '民营企业职员', '自主电商创业'];
        c.careerTitle = pick(titles);
        const guideMult = clamp(c.careerBonus || 1, 0.9, 1.5);
        c.annualIncome = Math.min(3000000, roundInt(rand(90000, 160000) * rankMult * s.city.salaryMult * 0.85 * guideMult));
        addLog(s, '子女就业', `${c.name}大学毕业：入职${c.careerTitle}`, `起薪年入约 ${fmtMoney(c.annualIncome)}${guideMult > 1.05 ? `（含家长早期财商/择业引导加成 ×${guideMult.toFixed(2)}）` : ''}。`);
      }
      if (c.age > 22 && c.age < 50 && c.annualIncome > 0) c.annualIncome = Math.min(3000000, roundInt(c.annualIncome * rand(1.02, 1.07)));
      if (c.age >= 26 && c.age <= 34 && !c.married && Math.random() < 0.28) {
        c.married = true;
        addLog(s, '家有喜事', `${c.name}喜结连理组建小家庭！`, '看着孩子步入礼堂，你眼眶微湿。可在「子女」页资助婚房。');
        s.stats.mood = clamp(s.stats.mood + 8, 0, 100);
      }
      if (c.married && !c.hasGrandchild && c.age >= 28 && Math.random() < 0.35) {
        c.hasGrandchild = true;
        addLog(s, '含饴弄孙', `喜得${Math.random() < 0.5 ? '小孙子' : '小孙女'}！`, `${c.name}添丁进口，你升级当爷爷/奶奶啦！`);
        s.stats.mood = clamp(s.stats.mood + 12, 0, 100);
      }
    }

    // 拆迁锦鲤
    if (hasTalent(s, 'lucky_demolition') && !s.flags.demolitionTriggered && s.age >= 20 && s.age <= 45 && Math.random() < 0.09) {
      s.flags.demolitionTriggered = true;
      const windfall = roundInt(rand(900000, 2600000) * (0.6 + s.city.houseMult * 0.4));
      s.finance.cash += windfall;
      s.stats.mood = clamp(s.stats.mood + 15, 0, 100);
      addLog(s, '天降横财', `老宅拆迁大礼包：进账 ${fmtMoney(windfall)}！`, '【拆迁锦鲤】生效！一纸补偿协议让你少奋斗十年！');
      showToast(`🎉 老宅拆迁大礼包 +${fmtMoney(windfall)}！`, 'success');
    }

    evolveBodyAnnual(s);
    if (s.age >= 18 && s.romance.status === 'single') s.romance.candidates = generateCandidates(s);
    recordYearSnapshot(s);
  }

  function recordYearSnapshot(s) {
    s.yearlyHistory.push({
      age: s.age, netWorth: calcNetWorth(s), cash: s.finance.cash, health: s.stats.health, mood: s.stats.mood
    });
  }

  // =========================================================================
  // 6. 伴侣/相亲候选人与子女生成
  // =========================================================================
  function generateCandidates(s, channel = 'mixed') {
    const targetGender = s.gender === '男' ? '女' : '男';
    const jobsByTier = {
      poor: ['奶茶店长', '物流专员', '工厂技师', '客服主管', '幼师'],
      working: ['小学教师', '医院护士', '财务会计', '国企职员', '设计师', '程序员'],
      welloff: ['互联网产品经理', '三甲医生', '银行客户经理', '公务员', '外企主管'],
      rich: ['投行经理', '家族企业副总', '独立建筑师', '律所合伙人', '品牌主理人'],
      elite: ['资本投资总监', '集团接班人', '跨国高管', '艺术画廊主理人']
    };
    const list = [];
    for (let i = 0; i < 4; i++) {
      let fam;
      if (channel === 'elite') {
        fam = weightedPick(PARTNER_FAMILY_TIERS.map(t => ({ ...t, weight: t.key === 'elite' ? 28 : (t.key === 'rich' ? 42 : (t.key === 'welloff' ? 25 : 5)) })));
      } else if (channel === 'matchmaker') {
        fam = weightedPick(PARTNER_FAMILY_TIERS.map(t => ({ ...t, weight: t.key === 'welloff' ? 42 : (t.key === 'working' ? 35 : (t.key === 'rich' ? 16 : 7)) })));
      } else {
        fam = weightedPick(PARTNER_FAMILY_TIERS);
      }
      const per = pick(PARTNER_PERSONALITIES);
      const candAge = clamp(s.age + randInt(-4, 4), 18, 65);
      const baseInc = fam.key === 'elite' ? rand(90000, 260000) : (fam.key === 'rich' ? rand(55000, 140000) : (fam.key === 'welloff' ? rand(32000, 72000) : (fam.key === 'working' ? rand(20000, 42000) : rand(12000, 26000))));
      const qIncome = roundInt(baseInc * s.city.salaryMult * 0.85);
      const beauty = clamp(randInt(52, 94) + (fam.key === 'elite' ? 6 : 0), 40, 99);
      const height = targetGender === '女' ? randInt(156, 175) : randInt(169, 189);
      const support = clamp(randInt(48, 86) + per.supportBonus + fam.supportMod + (hasTalent(s, 'family_warmth') ? 6 : 0), 25, 99);
      const channelLabels = {
        mixed: s.age <= 24 ? pick(['大学校园邂逅', '朋友聚会认识', '亲戚牵线介绍', '兴趣社团结识']) : pick(['同事/客户结识', '亲戚介绍相亲', '朋友攒局认识', '相亲角匹配']),
        matchmaker: '资深红娘严选相亲',
        elite: '高端精英圈层酒会'
      };
      list.push({
        id: uid(), name: randomFullName(targetGender), gender: targetGender, age: candAge,
        job: pick(jobsByTier[fam.key]), beauty, height,
        familyKey: fam.key, familyLabel: fam.label, familyDesc: fam.desc, familyAid: fam.aid,
        quarterlyIncome: qIncome, support,
        personalityKey: per.key, personality: per.name, personalityDesc: per.desc,
        source: channelLabels[channel] || '缘分邂逅', affection: randInt(48, 66), health: randInt(76, 95)
      });
    }
    return list;
  }

  function createChild(s, isTwin = false) {
    const g = Math.random() < 0.5 ? '男' : '女';
    const pInt = s.romance.partner ? (['elite', 'rich'].includes(s.romance.partner.familyKey) ? 68 : 58) : 55;
    const baseInt = clamp(Math.round(s.stats.intellect * 0.45 + pInt * 0.3 + randInt(12, 30)), 32, 92);
    const pool = g === '男' ? MALE_NAMES : FEMALE_NAMES;
    const usedNames = new Set([s.name, ...(s.children || []).map(x => x.name)]);
    let cName = s.name[0] + pick(pool);
    for (let tries = 0; tries < 8 && usedNames.has(cName); tries++) cName = s.name[0] + pick(pool);
    return {
      id: uid(), name: cName, gender: g, age: 0,
      health: randInt(74, 96), intellect: baseInt,
      talent: pick(['数理敏感', '艺术灵气', '表达达人', '运动健将', '情绪稳定', '好奇宝宝', '动手奇才']),
      happiness: randInt(75, 95), bond: clamp(78 + (hasTalent(s, 'family_warmth') ? 8 : 0), 60, 98),
      eduLevel: isTwin ? '双胞胎新生儿' : '新生儿', eduStyle: 'normal', direction: '天真活泼', careerBonus: 1,
      careerTitle: '', annualIncome: 0, married: false, hasGrandchild: false, quarterlyCost: 0, helpedHouse: false
    };
  }

  // =========================================================================
  // 7. 季度决策与虎扑风随机事件引擎
  // =========================================================================
  function buildQuarterEvent(s) {
    return enrichQuarterEvent(s, buildQuarterEventRaw(s));
  }

  function buildQuarterEventRaw(s) {
    // 1) 3岁Q3 幼儿园入园
    if (s.age === 3 && s.quarter === 3 && s.education.level === '未入学') {
      return {
        isMilestone: true, badge: '人生节点 · 启蒙入园', title: '3岁了，该上哪所幼儿园？',
        desc: `看着你背上小书包，父母商量起你的第一所学校（家庭年入约 ${fmtMoney(s.origin.annualIncome)}）。`,
        choices: [
          {
            title: '入读双语国际幼儿园', tag: '精英启蒙', desc: '外教环绕、钢琴绘本全配齐，智力与气质起跑线拉满。',
            preview: '智力+6 · 魅力+4 · 情商+3', cost: s.origin.key === 'poor' ? 2000 : 0,
            run: (st) => {
              if (st.origin.key === 'poor') st.finance.cash -= 2000;
              st.stage = 'kindergarten'; st.education.level = '幼儿园'; st.education.schoolName = '博雅双语国际幼儿园';
              return { text: '你在双语幼儿园学会了儿歌与简单英语，落落大方很受老师喜爱。', deltas: applyStatDelta(st, { intellect: 6, charm: 4, eq: 3 }) };
            }
          },
          {
            title: '入读家门口公立普惠园', tag: '稳妥之选', desc: '伙食靠谱、作息规律，和同小区小伙伴打成一片。',
            preview: '健康+4 · 情商+4 · 心态+4',
            run: (st) => {
              st.stage = 'kindergarten'; st.education.level = '幼儿园'; st.education.schoolName = '示范公立幼儿园';
              return { text: '公立园大锅饭香喷喷，你每天午睡香甜，结交了一帮发小。', deltas: applyStatDelta(st, { health: 4, eq: 4, mood: 4 }) };
            }
          },
          {
            title: '乡邻托管/快乐散养启蒙', tag: '自由天性', desc: '在泥巴和积木里释放天性，体质和心态都倍儿棒。',
            preview: '健康+6 · 心态+6 · 智力+1',
            run: (st) => {
              st.stage = 'kindergarten'; st.education.level = '幼儿园'; st.education.schoolName = '快乐启蒙园';
              return { text: '你拥有了无忧无虑的童年开端，爬树摸鱼样样精通。', deltas: applyStatDelta(st, { health: 6, mood: 6, intellect: 1 }) };
            }
          }
        ]
      };
    }

    // 2) 6岁Q3 小学入学
    if (s.age === 6 && s.quarter === 3 && s.education.level !== '小学') {
      const richFamily = ['middle', 'scholar', 'merchant', 'tycoon'].includes(s.origin.key);
      return {
        isMilestone: true, badge: '人生节点 · 幼升小', title: '6岁戴上红领巾，小学怎么选？',
        desc: '正式告别幼儿园，迈入义务教育第一站！学校氛围会深远影响你的学习习惯。',
        choices: [
          {
            title: '重点实验小学（卷学区/择校）', tag: richFamily ? '家境托举' : '咬牙拼一把',
            desc: '名师云集、学霸扎堆，打下极扎实基础，作业略多。', preview: '智力+7 · 心态-2 · 升学底蕴↑',
            run: (st) => {
              st.stage = 'primary'; st.education.level = '小学'; st.education.schoolTier = 'key'; st.education.schoolName = `${st.city.name}第一实验小学`;
              st.education.studyEffort += 10;
              return { text: '你进入重点实验小学，课桌上摆满练习册，成绩名列前茅！', deltas: applyStatDelta(st, { intellect: 7, mood: -2, eq: 2 }) };
            }
          },
          {
            title: '就近划片普通小学', tag: '均衡成长', desc: '走路十分钟到校，每天放学还能踢球打乒乓，劳逸结合。',
            preview: '健康+4 · 智力+4 · 情商+3',
            run: (st) => {
              st.stage = 'primary'; st.education.level = '小学'; st.education.schoolTier = 'normal'; st.education.schoolName = '向阳片区小学';
              return { text: '你在片区小学度过了轻松充实的一年级，老师夸你全面发展。', deltas: applyStatDelta(st, { health: 4, intellect: 4, eq: 3 }) };
            }
          },
          {
            title: '私立素质教育双语校', tag: '特长全面', desc: '社团丰富、外语演讲全安排，塑造国际视野与高情商。',
            preview: '魅力+6 · 情商+5 · 智力+4', disabled: !richFamily && s.finance.cash < 15000, disabledTip: '需中产家境或1.5万',
            run: (st) => {
              st.stage = 'primary'; st.education.level = '小学'; st.education.schoolTier = 'key'; st.education.schoolName = '枫叶双语实验学校';
              return { text: '小班制教学让你自信满满，汇报演出担任双语主持人！', deltas: applyStatDelta(st, { charm: 6, eq: 5, intellect: 4 }) };
            }
          }
        ]
      };
    }

    // 3) 12岁Q3 小升初
    if (s.age === 12 && s.quarter === 3 && s.education.level !== '初中') {
      const canKey = s.stats.intellect >= 56 || ['scholar', 'tycoon'].includes(s.origin.key);
      return {
        isMilestone: true, badge: '人生节点 · 小升初', title: '12岁迈入初中，青春期序幕拉开',
        desc: `告别小学生身份！凭借当前智力(${s.stats.intellect})与平时积累，你迎来了初中择校。`,
        choices: [
          {
            title: canKey ? '考入市重点实验中学' : '冲刺民办名校实验班', tag: canKey ? '学霸录取' : '需要实力',
            desc: '超高重高率、全员冲刺，三年后直指省重点高中！', preview: '智力+7 · 心态-3 · 中考优势↑',
            disabled: !canKey && s.stats.intellect < 48, disabledTip: '智力需≥48',
            run: (st) => {
              st.stage = 'middle'; st.education.level = '初中'; st.education.schoolTier = 'key'; st.education.schoolName = `${st.city.name}外国语实验中学`;
              st.education.studyEffort += 12;
              return { text: '你披荆斩棘拿到实验班入场券，同桌都是年级前百！', deltas: applyStatDelta(st, { intellect: 7, mood: -3 }) };
            }
          },
          {
            title: '就近入读普通公办初中', tag: '顺其自然', desc: '压力适中，有时间发展篮球、音乐与死党友情。',
            preview: '健康+4 · 情商+4 · 智力+3',
            run: (st) => {
              st.stage = 'middle'; st.education.level = '初中'; st.education.schoolTier = 'normal'; st.education.schoolName = '城关第三中学';
              return { text: '你在公办初中很快混熟朋友圈，放学后的球场满是汗水。', deltas: applyStatDelta(st, { health: 4, eq: 4, intellect: 3 }) };
            }
          },
          {
            title: '走体育/艺术特长生路线', tag: '另辟蹊径', desc: '文化课稳住同时猛练特长，未来可靠艺体杀出重围。',
            preview: '健康+6 · 魅力+6 · 心态+4',
            run: (st) => {
              st.stage = 'middle'; st.education.level = '初中'; st.education.schoolTier = 'normal'; st.education.schoolName = '育才艺体特色中学';
              return { text: '你在篮球/乐器领域大放异彩，成了全校风云人物！', deltas: applyStatDelta(st, { health: 6, charm: 6, mood: 4 }) };
            }
          }
        ]
      };
    }

    // 4) 15岁Q2 中考放榜
    if (s.age === 15 && s.quarter === 2 && s.education.degreeRank < 1) {
      const examScore = Math.round(s.stats.intellect * 0.72 + (s.education.schoolTier === 'key' ? 12 : 4) + s.city.eduBonus * 0.5 + randInt(-6, 9));
      const tier = examScore >= 64 ? 'key_high' : (examScore >= 47 ? 'normal_high' : 'vocational');
      return {
        isMilestone: true, badge: '重大节点 · 中考放榜',
        title: `中考出分！结果：${tier === 'key_high' ? '稳进省重点高中！' : (tier === 'normal_high' ? '达到普通高中线' : '遭遇普职分流')}`,
        desc: `六月蝉鸣里查分页面刷新：凭借智力 ${s.stats.intellect} 与三年积累，你面临人生第一次重要分流！`,
        choices: [
          {
            title: tier === 'key_high' ? '昂首迈入省重点高中（清北摇篮）' : '升入普通高中备战高考',
            tag: tier === 'key_high' ? '重点录取' : '普高路线',
            desc: tier === 'key_high' ? '全市最顶尖师资与竞赛资源，三年后剑指985/清北！' : '虽未进顶尖重高，高中三年仍有逆袭翻盘的机会。',
            preview: tier === 'key_high' ? '智力+8 · 心态+5 · 高考大加成' : '智力+5 · 心态+2',
            disabled: tier === 'vocational', disabledTip: '未达普高线',
            run: (st) => {
              st.stage = 'high'; st.education.level = tier === 'key_high' ? '重点高中' : '普通高中';
              st.education.schoolTier = tier === 'key_high' ? 'key' : 'normal';
              st.education.schoolName = tier === 'key_high' ? `${st.city.name}第一中学（省重点）` : `${st.city.name}实验高中`;
              st.education.degreeRank = 2;
              return { text: `你收到${st.education.schoolName}录取通知书，父母开心地摆了庆功宴！`, deltas: applyStatDelta(st, { intellect: tier === 'key_high' ? 8 : 5, mood: tier === 'key_high' ? 5 : 2 }) };
            }
          },
          {
            title: '入读中专/职高学硬核技术', tag: '技能立身',
            desc: '专攻汽修/数控/电商/烹饪，早早掌握手艺，18岁即可闯荡赚钱！', preview: '情商+6 · 实务↑ · 提前攒人脉',
            run: (st) => {
              st.stage = 'high'; st.education.level = '中专职高'; st.education.schoolTier = 'vocational'; st.education.schoolName = '现代机电与商贸职校';
              st.education.degreeRank = 1;
              return { text: '你在职校刻苦打磨实操手艺，人情世故飞速成熟。', deltas: applyStatDelta(st, { eq: 6, health: 3, mood: 2 }) };
            }
          },
          {
            title: '走国际高中/出国预备通道', tag: '家境加持',
            desc: '避开国内独木桥，全面准备海外名校申请（需富裕家境）。', preview: '魅力+6 · 情商+6 · 智力+5',
            disabled: !['merchant', 'tycoon'].includes(s.origin.key) && s.finance.cash < 150000, disabledTip: '需商贾/豪门或15万',
            run: (st) => {
              st.stage = 'high'; st.education.level = '重点高中'; st.education.schoolTier = 'key'; st.education.schoolName = '国际部A-Level中心';
              st.education.degreeRank = 2;
              return { text: '你进入国际高中，多元化课程让你眼界大开。', deltas: applyStatDelta(st, { charm: 6, eq: 6, intellect: 5, mood: 4 }) };
            }
          }
        ]
      };
    }

    // 5) 18岁Q2（或复读19岁Q2）高考放榜
    if ((s.age === 18 || (s.age === 19 && s.flags.repeatedGaokao)) && s.quarter === 2 && !s.flags.gaokaoDone) {
      if (s.education.schoolTier === 'vocational') {
        return {
          isMilestone: true, badge: '成人礼 · 18岁出社会', title: '18岁职校毕业，开启社会人生！',
          desc: '手握实操技能与满腔热血，直接进职场、对口升大专，还是直接摆摊创业？',
          choices: [
            {
              title: '进入实业/技术行业正式上班', tag: '脚踏实地', desc: '从基层技师/销售做起，早三年攒第一桶金。',
              preview: '入职实业线 · 季薪约¥1.6万+',
              run: (st) => { st.flags.gaokaoDone = true; enterCareer(st, 'industry', 0); return { text: `你顺利入职成为「${st.career.title}」，迈入打工人行列！`, deltas: applyStatDelta(st, { eq: 5, mood: 3 }) }; }
            },
            {
              title: '单招考入高职大专（3年制）', tag: '提升学历', desc: '再深造三年拿大学文凭，校园交友恋爱两不误。',
              preview: '入读大专 · 智力+4 · 情商+4',
              run: (st) => {
                st.flags.gaokaoDone = true; st.stage = 'university'; st.education.level = '大专'; st.education.degreeRank = 3;
                st.education.schoolName = `${st.city.name}职业技术学院`; st.education.major = '电子/机械制造'; st.education.majorId = 'eng';
                st.flags.uniGradAge = st.age + 3;
                return { text: '你通过单招进入大专院校，开启大学三年！', deltas: applyStatDelta(st, { intellect: 4, eq: 4, mood: 4 }) };
              }
            },
            {
              title: '直接做自由职业/小本创业', tag: '敢闯敢拼', desc: '不等了，直接自己当老板！',
              preview: '进入创业轨 · 现金+¥1万启动补贴',
              run: (st) => { st.flags.gaokaoDone = true; enterCareer(st, 'freelance', 0); st.finance.cash += 10000; return { text: '父母塞给你1万元启动金，你摩拳擦掌准备闯江湖！', deltas: applyStatDelta(st, { eq: 6, mood: 5 }) }; }
            }
          ]
        };
      }

      if (s.education.gaokaoScore === null || s.education.gaokaoScoreAge !== s.age) {
        const baseScore = 268 + s.stats.intellect * 4.05 + (s.education.schoolTier === 'key' ? 36 : 8) + s.city.eduBonus * 1.2 + (s.education.studyEffort - 50) * 0.65 + (s.flags.repeatedGaokao ? 32 : 0) + randInt(-32, 32);
        s.education.gaokaoScore = clamp(Math.round(baseScore), 240, 732);
        s.education.gaokaoScoreAge = s.age;
      }
      const score = s.education.gaokaoScore;
      let uniLevel = '大专', degreeRank = 3, uniName = `${s.city.name}职业技术大学`;
      if (score >= 675) { uniLevel = '清北C9'; degreeRank = 8; uniName = pick(['清华大学', '北京大学', '复旦大学', '上海交通大学', '浙江大学']); }
      else if (score >= 630) { uniLevel = '985'; degreeRank = 7; uniName = pick(['南京大学', '武汉大学', '华中科技大学', '中山大学', '哈尔滨工业大学']); }
      else if (score >= 590) { uniLevel = '211'; degreeRank = 6; uniName = pick(['上海财经大学', '苏州大学', '西南交通大学', '北京邮电大学', '南京理工']); }
      else if (score >= 540) { uniLevel = '一本'; degreeRank = 5; uniName = `${s.city.name}重点理工大学`; }
      else if (score >= 470) { uniLevel = '二本'; degreeRank = 4; uniName = `${s.city.name}应用科技学院`; }

      const finishGK = (st, majorObj) => {
        st.flags.gaokaoDone = true;
        st.flags.uniGradAge = st.age + (degreeRank === 3 ? 3 : 4);
        if (st.flags.repeatedGaokao && degreeRank >= 5) unlockAch(st, 'second_chance');
        return enrollUniversity(st, uniLevel, degreeRank, uniName, majorObj);
      };

      const gkChoices = [
        { title: `入读 ${uniName} · 计算机与AI`, tag: '高薪风口', desc: '互联网、AI与科技创业黄金专业，毕业起薪全校领跑。', preview: `学历:${uniLevel} · 智力+5 · 大厂/科研加成`, run: (st) => finishGK(st, MAJORS[0]) },
        { title: `入读 ${uniName} · 金融经管 / 法学公管`, tag: '体面多金', desc: '进可考公考编稳如泰山，退可入券商律所纵横商界。', preview: `学历:${uniLevel} · 情商+5 · 金融/体制加成`, run: (st) => finishGK(st, Math.random() < 0.5 ? MAJORS[1] : MAJORS[3]) },
        { title: `入读 ${uniName} · 临床医学 / 硬核工科`, tag: '越老越香', desc: '专业壁垒深厚，实业制造、科研院所与三甲医院硬通货。', preview: `学历:${uniLevel} · 智力+4 · 稳定加成`, run: (st) => finishGK(st, Math.random() < 0.5 ? MAJORS[2] : MAJORS[4]) }
      ];
      if (score < 630 && !s.flags.repeatedGaokao) {
        gkChoices.push({
          title: '不甘心！高四复读一年再战高考', tag: '破釜沉舟',
          desc: '再熬一年苦读冲刺更高名校（来年高考额外+32分，逆风翻盘！）。', preview: '智力+6 · 心态-4 · 明年再战',
          run: (st) => {
            st.flags.repeatedGaokao = true; st.stage = 'high';
            st.education.studyEffort = clamp(st.education.studyEffort + 12, 0, 100);
            return { text: '你撕掉志愿表背起书包走进复读班，发誓明年一雪前耻！', deltas: applyStatDelta(st, { intellect: 6, mood: -4, health: -2 }) };
          }
        });
      } else {
        gkChoices.push({
          title: '不读大学，直接踏入社会闯荡', tag: '早入江湖',
          desc: '省下四年青春直接赚钱攒经验，或开启草根创业传奇。', preview: '直接就业 · 现金+¥1.5万 · 情商+5',
          run: (st) => { st.flags.gaokaoDone = true; enterCareer(st, 'industry', 0); st.finance.cash += 15000; return { text: '你把社会当作最好的大学，直接上岗开启打拼之路！', deltas: applyStatDelta(st, { eq: 5, mood: 2 }) }; }
        });
      }

      return {
        isMilestone: true,
        badge: s.flags.repeatedGaokao ? '复读大考 · 二战高考放榜' : '人生大考 · 高考放榜',
        title: `高考揭晓：${score} 分！达到「${uniLevel}」录取线`,
        desc: `查分页面弹出那一刻手心全是汗——${score >= 630 ? '亲戚群直接红包刷屏祝贺！' : (score >= 540 ? '稳稳上线，多年挑灯夜战开花结果！' : '分数虽有遗憾，人生是马拉松，选对方向照样起飞！')}`,
        choices: gkChoices
      };
    }

    // 6) 大学毕业分叉口
    const targetUniGradAge = s.flags.uniGradAge || (s.education.degreeRank === 3 ? 21 : 22);
    if (s.age === targetUniGradAge && s.quarter === 2 && s.stage === 'university') {
      const canGrad = s.stats.intellect >= 58 || s.education.degreeRank >= 6;
      const canTech = s.education.degreeRank >= 5 || s.education.majorId === 'cs' || s.stats.intellect >= 68;
      return {
        isMilestone: true, badge: '人生分叉口 · 大学毕业',
        title: `从${s.education.schoolName}毕业了！你的第一站去哪？`,
        desc: `抛出学士帽，你手握「${s.education.level} · ${s.education.major}」文凭，站在命运十字路口。`,
        choices: [
          {
            title: '保研/考研上岸，攻读硕士研究生（3年）', tag: '深造蓄力',
            desc: '提升学历天花板，敲开顶级大厂、科研院所与高校的敲门砖！', preview: '读研3年 · 智力+8 · 毕业起薪跃升',
            disabled: !canGrad, disabledTip: '需智力≥58或211+',
            run: (st) => {
              st.flags.graduatedCollege = true; st.flags.gradEndAge = st.age + 3;
              st.stage = 'grad'; st.education.level = '硕士在读';
              return { text: '挑灯备考终上岸！你收到重点高校硕士录取通知书！', deltas: applyStatDelta(st, { intellect: 8, mood: 4 }) };
            }
          },
          {
            title: canTech ? '秋招拿下互联网/AI大厂Offer' : '进入实业/专业服务公司上班', tag: canTech ? '高薪冲锋' : '稳健就业',
            desc: canTech ? '总包诱人节奏快，年轻趁能熬夜先攒第一桶金！' : '进入成熟企业从专员做起，积累人脉与行业经验。',
            preview: canTech ? '入职大厂 · 高起薪' : '入职实业/专业线',
            run: (st) => {
              st.flags.graduatedCollege = true;
              const track = canTech ? (['fin', 'med'].includes(st.education.majorId) ? 'pro' : 'tech') : 'industry';
              enterCareer(st, track, st.education.degreeRank >= 7 ? 1 : 0);
              return { text: `你斩获Offer正式入职「${st.career.title}」，季薪 ${fmtMoney(st.career.quarterlySalary)}！`, deltas: applyStatDelta(st, { eq: 4, mood: 5 }) };
            }
          },
          {
            title: '上岸体制内/国企/公务员编制', tag: '宇宙尽头',
            desc: '铁饭碗、工作生活平衡、相亲市场顶级硬通货、晚年高额养老金！', preview: '入职体制内 · 极稳高养老金',
            run: (st) => {
              st.flags.graduatedCollege = true;
              if (st.stats.intellect + st.stats.eq >= 105 || Math.random() < 0.72) {
                enterCareer(st, 'gov', st.education.degreeRank >= 7 ? 1 : 0);
                return { text: '恭喜上岸！政审体检一路绿灯，全家开香槟庆祝！', deltas: applyStatDelta(st, { mood: 10, eq: 4 }) };
              }
              enterCareer(st, 'industry', 0);
              return { text: '国考差0.8分惜败进面未录，你先入职稳健实业过渡，随时可在职业大厅转轨。', deltas: applyStatDelta(st, { mood: -4, eq: 3 }) };
            }
          },
          {
            title: '毕业即创业 / 做独立自由职业者', tag: '不甘平庸',
            desc: '不想看老板脸色，去「投资与创业」板块开启自己的商业版图！', preview: '全职创业轨 · 创业补贴¥3万',
            run: (st) => {
              st.flags.graduatedCollege = true; enterCareer(st, 'freelance', 0); st.finance.cash += 30000;
              return { text: '你申请到3万元大学生创业扶持金，誓要做自己的老板！', deltas: applyStatDelta(st, { eq: 5, mood: 6 }) };
            }
          }
        ]
      };
    }

    // 7) 硕士毕业
    const targetGradAge = s.flags.gradEndAge || 25;
    if (s.age === targetGradAge && s.quarter === 2 && s.stage === 'grad') {
      return {
        isMilestone: true, badge: '人生分叉口 · 硕士毕业', title: `${s.age}岁硕士毕业答辩通过！下一站？`,
        desc: '三年科研与实习淬炼，你已成为高端人才市场香饽饽。读博冲学术巅峰，还是高薪入职？',
        choices: [
          {
            title: '继续攻读博士学位（3年冲顶刊）', tag: '学术巅峰', desc: '直奔高校教职、国家研究院、院士与硬科技创业之路！', preview: '读博3年 · 智力+10 · 季补¥9,500',
            run: (st) => { st.education.level = '博士在读'; st.education.degreeRank = Math.max(st.education.degreeRank, 9); st.flags.phdEndAge = st.age + 3; st.stage = 'phd'; return { text: '你成功申博进入顶尖课题组，发誓攻克前沿难题！', deltas: applyStatDelta(st, { intellect: 10, health: -2, mood: 3 }) }; }
          },
          {
            title: '以SP Offer入职科技大厂 / 头部金融医疗', tag: '高薪起飞', desc: '硕士直接定级中高级岗，薪资起点碾压同龄人！', preview: '定级L2高薪岗 · 季薪¥6万+',
            run: (st) => { st.education.level = '硕士'; st.education.degreeRank = Math.max(st.education.degreeRank, 9); const tr = ['fin', 'med', 'law'].includes(st.education.majorId) ? 'pro' : 'tech'; enterCareer(st, tr, 1); return { text: `你手握多个SP Offer，定级入职「${st.career.title}」！`, deltas: applyStatDelta(st, { mood: 8, eq: 4 }) }; }
          },
          {
            title: '人才引进进入体制内/选调生', tag: '副科起点', desc: '硕士选调定级高晋升宽，稳步冲击处级厅级！', preview: '体制内L2起点 · 极稳高福利',
            run: (st) => { st.education.level = '硕士'; st.education.degreeRank = Math.max(st.education.degreeRank, 9); enterCareer(st, 'gov', 1); return { text: '你通过高层次人才引进走上选调生岗位！', deltas: applyStatDelta(st, { mood: 8, eq: 5 }) }; }
          },
          {
            title: '进入研究院/高校从事科研工作', tag: '科研报国', desc: '进入科研院所担任助理研究员，潜心钻研前沿技术。', preview: '入职科研线L2 · 智力+4',
            run: (st) => { st.education.level = '硕士'; st.education.degreeRank = Math.max(st.education.degreeRank, 9); enterCareer(st, 'research', 1); return { text: '你顺利入职国家级研究院，穿上科研白大褂。', deltas: applyStatDelta(st, { intellect: 4, mood: 6 }) }; }
          }
        ]
      };
    }

    // 8) 博士毕业
    const targetPhdAge = s.flags.phdEndAge || 28;
    if (s.age === targetPhdAge && s.quarter === 2 && s.stage === 'phd') {
      return {
        isMilestone: true, badge: '荣耀加冕 · 博士毕业', title: `${s.age}岁戴上博士帽！开启学术或商业巅峰`,
        desc: '多篇顶刊顺利答辩毕业，安家费与顶级Offer纷纷抛来橄榄枝！',
        choices: [
          {
            title: '入职双一流高校/顶尖研究院搞科研', tag: '学界正统', desc: '获安家费¥25万，走副教授→教授→杰青→院士之路！', preview: '科研线L3 · 现金+¥25万',
            run: (st) => { st.education.level = '博士'; st.education.degreeRank = 10; unlockAch(st, 'phd_done'); enterCareer(st, 'research', 2); st.finance.cash += 250000; return { text: '你获聘重点高校特聘副教授，拿到25万元人才安家费！', deltas: applyStatDelta(st, { mood: 10, intellect: 5 }) }; }
          },
          {
            title: '空降科技大厂AI研究院担任专家', tag: '百万年薪起点', desc: '工业界顶级薪酬待遇，直接成为核心技术专家！', preview: '科技大厂L3专家 · 季薪¥10万+',
            run: (st) => { st.education.level = '博士'; st.education.degreeRank = 10; unlockAch(st, 'phd_done'); enterCareer(st, 'tech', 2); st.finance.cash += 120000; return { text: '科技巨头开出天价签约费，你正式出任核心AI专家！', deltas: applyStatDelta(st, { mood: 10, eq: 4 }) }; }
          },
          {
            title: '携专利成果创办硬科技公司', tag: '科学家创业', desc: '拿政府科创引导基金¥60万，走产学研商业化暴富之路！', preview: '创业线 · 获资助¥60万',
            run: (st) => { st.education.level = '博士'; st.education.degreeRank = 10; unlockAch(st, 'phd_done'); enterCareer(st, 'freelance', 1); st.finance.cash += 600000; return { text: '核心专利获科创基金60万注资，快去创业面板创办独角兽吧！', deltas: applyStatDelta(st, { eq: 6, mood: 9 }) }; }
          }
        ]
      };
    }

    // 8.5) 45岁 / 50岁 中年节奏与半退休抉择（可开启一年制加速）
    if ((s.age === 45 && s.quarter === 1 && !s.flags.midlifeChoice45) || (s.age === 50 && s.quarter === 1 && !s.flags.midlifeChoice50)) {
      if (!s.career.isRetired && !s.career.semiRetired) {
        const flagKey = s.age === 45 ? 'midlifeChoice45' : 'midlifeChoice50';
        const nw = calcNetWorth(s);
        const canEarlyRetire = nw >= 3000000;
        return {
          isMilestone: true,
          badge: s.age === 45 ? '不惑之后 · 节奏分水岭' : '知天命 · 半退休节点',
          title: `${s.age}岁了！要不要转入半退休，或开启「一年制」加速？`,
          desc: `当前净资产 ${fmtMoney(nw)}。步入人生下半场，你可以选择退居二线轻松顾问、继续全力冲刺，或者财富自由提前退休；开启「一年制」后每次决策直接推进一整年（随时可在首页切换回季度制）。`,
          choices: [
            {
              title: '🍵 转入半退休状态（顾问轻松模式）+ 开启一年制', tag: '半退休 · 加速',
              desc: '减少加班应酬，保留55%薪资/顾问费，衰老与精力消耗减半，并自动开启「一年制」节奏。',
              preview: '半退休 · 薪资55% · 精力+12 · 健康+5 · 心态+8 · 一年制',
              run: (st) => {
                st.flags[flagKey] = true;
                st.career.semiRetired = true;
                st.flags.annualPace = true;
                if (st.career.hasJob && st.career.quarterlySalary > 0) {
                  st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 0.55);
                  if (!st.career.title.includes('顾问')) st.career.title = `半退顾问·${st.career.title}`;
                }
                addLog(st, '半退休', `${st.age}岁转入半退休状态`, '选择顾问轻松模式并开启一年制加速，把更多时间留给健康与家人。');
                return { text: '你潇洒转入半退休顾问节奏，压力骤减，游戏已自动开启「一年制」加速！', deltas: applyStatDelta(st, { health: 5, mood: 8, energy: 12 }) };
              }
            },
            {
              title: '🔥 继续全力冲刺事业巅峰（保持季度精耕）', tag: '事业冲刺',
              desc: '趁着经验与人脉正值黄金期再拼几年！50岁时若仍在岗还可再次选择半退休。',
              preview: '薪资+8% · 情商+3 · 心态+3 · 精力-5',
              run: (st) => {
                st.flags[flagKey] = true;
                if (st.career.hasJob && st.career.quarterlySalary > 0) {
                  st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.08);
                }
                return { text: '宝刀未老！你决定继续坐镇一线冲刺事业高峰，薪资小幅上调！', deltas: applyStatDelta(st, { eq: 3, mood: 3, energy: -5 }) };
              }
            },
            {
              title: '🌿 提前财务自由退休 + 开启一年制', tag: '提前退休',
              desc: '净资产满300万即可彻底告别职场，靠理财、房租与企业分红享受自由人生！',
              preview: '提前退休 · 健康+8 · 心态+12 · 一年制',
              disabled: !canEarlyRetire, disabledTip: '需净资产 ≥ ¥300万',
              run: (st) => {
                st.flags[flagKey] = true;
                st.flags.retireOffered = true;
                st.career.isRetired = true;
                st.career.semiRetired = false;
                st.career.hasJob = false;
                st.stage = 'retired';
                st.career.quarterlyPension = roundInt(computeQuarterlyPension(st) * 0.65);
                st.career.title = '财务自由提前退休';
                st.flags.annualPace = true;
                addLog(st, '提前退休', `${st.age}岁实现财务自由提前退休`, `净资产达 ${fmtMoney(calcNetWorth(st))}，告别职场开启一年制悠闲人生！`);
                return { text: '恭喜实现提前退休！告别打卡上班，已为你开启「一年制」加速！', deltas: applyStatDelta(st, { health: 8, mood: 12, energy: 15 }) };
              }
            }
          ]
        };
      }
      s.flags[s.age === 45 ? 'midlifeChoice45' : 'midlifeChoice50'] = true;
    }

    // 9) 60岁Q1 退休抉择
    if (s.age === 60 && s.quarter === 1 && !s.flags.retireOffered) {
      const calcPension = computeQuarterlyPension(s);
      return {
        isMilestone: true, badge: '花甲之年 · 退休节点', title: '60岁了！是否办理光荣退休手续？',
        desc: `风雨兼程数十年，社保累计缴纳 ${Math.floor(s.career.socialQuarters / 4)} 年。现在退休每季可领养老金 ${fmtMoney(calcPension)}！`,
        choices: [
          {
            title: '正式光荣退休，开启惬意晚年！', tag: '享受人生', desc: `每季稳拿养老金 ${fmtMoney(calcPension)}，钓鱼旅居含饴弄孙！`,
            preview: `季养老金 ${fmtMoneyShort(calcPension)} · 健康+6 · 心态+10`,
            run: (st) => { st.flags.retireOffered = true; st.career.isRetired = true; st.career.hasJob = false; st.stage = 'retired'; st.career.quarterlyPension = computeQuarterlyPension(st); st.career.title = `退休${st.career.title}`; return { text: `光荣退休！每季度 ${fmtMoney(st.career.quarterlyPension)} 养老金准时到账！`, deltas: applyStatDelta(st, { health: 6, mood: 10 }) }; }
          },
          {
            title: '接受返聘/延迟退休再干5年', tag: '老骥伏枥', desc: '保留高薪职位继续发光发热，65岁退休时养老金再涨25%！',
            preview: '继续拿高薪 · 健康-3 · 养老金+25%', disabled: !s.career.hasJob, disabledTip: '当前无在职岗位',
            run: (st) => { st.flags.retireOffered = true; st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.05); return { text: '单位极力挽留你做首席顾问，你精神矍铄决定再干五年！', deltas: applyStatDelta(st, { health: -3, mood: 4, eq: 3 }) }; }
          },
          {
            title: '退居二线，专心管家族资产与投资', tag: '财富管家', desc: '领退休金同时把全部精力放在理财、房产和企业股权管理上。',
            preview: `领养老金 ${fmtMoneyShort(calcPension)} · 智力+3 · 心态+6`,
            run: (st) => { st.flags.retireOffered = true; st.career.isRetired = true; st.career.hasJob = false; st.stage = 'retired'; st.career.quarterlyPension = computeQuarterlyPension(st); st.career.title = '退休投资家'; return { text: '退居幕后喝茶看盘，运筹帷幄！', deltas: applyStatDelta(st, { intellect: 3, mood: 6 }) }; }
          }
        ]
      };
    }

    if (s.age === 65 && s.quarter === 1 && !s.career.isRetired) {
      s.career.isRetired = true; s.career.hasJob = false; s.stage = 'retired';
      s.career.quarterlyPension = roundInt(computeQuarterlyPension(s) * 1.25);
      addLog(s, '退休', '65岁圆满退休，高额养老金生效', `感谢延退五年坚持，每季养老金升至 ${fmtMoney(s.career.quarterlyPension)}！`);
    }

    return buildRegularQuarterChoices(s);
  }

  function enrollUniversity(st, uniLevel, degreeRank, uniName, majorObj) {
    st.stage = 'university'; st.education.level = uniLevel; st.education.degreeRank = degreeRank;
    st.education.schoolName = uniName; st.education.major = majorObj.name; st.education.majorId = majorObj.id; st.education.hasDegree = true;
    return { text: `你提着行李跨进「${uniName}」校门，成为${majorObj.name}专业大一新生！`, deltas: applyStatDelta(st, { intellect: degreeRank >= 7 ? 7 : 4, mood: 6, eq: 3 }) };
  }

  function enterCareer(st, trackId, levelIdx = 0) {
    const tr = CAREER_TRACKS[trackId] || CAREER_TRACKS.industry;
    const lvl = clamp(levelIdx, 0, tr.levels.length - 1);
    const majorObj = MAJORS.find(m => m.id === st.education.majorId);
    const majorMult = (majorObj && majorObj.trackAffinity.includes(trackId)) ? majorObj.salaryBonus : 1.0;
    const eduMult = 0.85 + st.education.degreeRank * 0.05;
    st.stage = 'work'; st.career.hasJob = true; st.career.isRetired = false;
    st.career.trackId = trackId; st.career.trackName = tr.name; st.career.level = lvl; st.career.title = tr.levels[lvl].title;
    st.career.quarterlySalary = roundInt(tr.levels[lvl].qSalary * st.city.salaryMult * majorMult * eduMult);
    st.career.performance = 58;
  }

  function computeQuarterlyPension(s) {
    const tr = CAREER_TRACKS[s.career.trackId] || CAREER_TRACKS.industry;
    const years = Math.min(42, Math.max(10, Math.floor(s.career.socialQuarters / 4)));
    const baseSal = s.career.quarterlySalary > 0 ? s.career.quarterlySalary : roundInt(22000 * s.city.salaryMult);
    const ratio = clamp(tr.pensionRate * (0.45 + years / 55), 0.25, 0.95);
    return Math.max(roundInt(5500 * s.city.livingMult), roundInt(Math.min(baseSal, 120000) * ratio));
  }

  function doVentureSprint(st) {
    if (st.finance.ventures.length > 0) {
      const boost = rand(1.12, 1.24);
      for (const v of st.finance.ventures) {
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * boost));
        if (v.quarterlyProfit > 0) v.quarterlyProfit = roundInt(v.quarterlyProfit * 1.08);
      }
      const dealBonus = roundInt(rand(15000, 48000) * (1 + st.stats.eq / 100));
      st.finance.cash += dealBonus;
      return { text: `亲自带队签下标杆大单！现金进账 ${fmtMoney(dealBonus)}，旗下公司估值显著跃升！`, deltas: applyStatDelta(st, { eq: 3, intellect: 2, health: -2, mood: 3 }) };
    }
    const earn = roundInt(rand(18000, 52000) * st.city.salaryMult * (0.7 + (st.stats.eq + st.stats.intellect) / 180));
    st.finance.cash += earn;
    return { text: `单子接到手软，自由业务净赚 ${fmtMoney(earn)}！`, deltas: applyStatDelta(st, { eq: 3, mood: 3, health: -2 }) };
  }

  function drawNonRepeatingStageEvent(s, poolKey, titleKey, badge, desc, targetCount = 4) {
    ensureV22State(s);
    const season = SEASON_TAG[s.quarter];
    const rawPool = STAGE_CHOICE_POOLS[poolKey] || [];
    const recent = new Set(s.flags.recentChoiceIds || []);
    const eligible = rawPool.filter(card => {
      if (card.seasons && !card.seasons.includes(s.quarter)) return false;
      if (card.cond && !card.cond(s)) return false;
      return true;
    });

    const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);
    const fresh = shuffle(eligible.filter(c => !recent.has(c.id)));
    const fallback = shuffle(eligible.filter(c => recent.has(c.id)));
    const ordered = fresh.concat(fallback);

    const selected = [];
    const usedIds = new Set();
    const usedSlots = new Set();

    const pickOne = (pred) => {
      const found = ordered.find(c => !usedIds.has(c.id) && pred(c));
      if (found) {
        selected.push(found);
        usedIds.add(found.id);
        if (found.slot) usedSlots.add(found.slot);
      }
    };

    // 健康或心态偏低时，确保本季一定有一张恢复卡避免死循环
    if (s.stats.health < 56 || s.stats.mood < 46) {
      pickOne(c => c.slot === 'health');
    }
    // 优先覆盖不同维度，每季 4 个方向各有侧重且不重样
    const slotOrder = shuffle(['grow', 'wealth', 'social', 'health', 'wild']);
    for (const sl of slotOrder) {
      if (selected.length >= targetCount) break;
      if (!usedSlots.has(sl)) pickOne(c => c.slot === sl);
    }
    for (const c of ordered) {
      if (selected.length >= targetCount) break;
      if (!usedIds.has(c.id)) {
        selected.push(c);
        usedIds.add(c.id);
      }
    }

    // 记录本季抽出的卡ID，扩大轮换窗口避免连续重复
    const memLimit = Math.max(8, Math.min(18, eligible.length - 1));
    const nextRecent = (s.flags.recentChoiceIds || []).concat(selected.map(c => c.id));
    s.flags.recentChoiceIds = nextRecent.slice(-memLimit);

    const api = {
      delta: applyStatDelta, rand, round: roundInt, clamp, money: fmtMoney,
      genCand: generateCandidates, hasTalent, workSprint: doWorkSprint, ventureSprint: doVentureSprint
    };

    const titles = STAGE_TITLES[titleKey] || STAGE_TITLES[poolKey] || ['四季更迭'];
    const titleStr = titles[(s.age * 4 + s.quarter + randInt(0, titles.length - 1)) % titles.length];

    return {
      isMilestone: false,
      badge,
      title: `${s.age}岁${season}季：${titleStr}`,
      desc,
      choices: selected.map(card => ({
        title: (card.id === 'wk_sprint' && s.career.trackId === 'research') ? '冲刺顶刊SCI论文 & 申报国家基金' : card.title,
        tag: card.tag,
        desc: card.desc,
        preview: card.preview,
        cost: card.cost || 0,
        run: (st) => card.run(st, api)
      }))
    };
  }

  // =========================================================================
  // 7.5 v3.0 命运拐点引擎（改变城市、职业、阶层、婚恋与人生轨迹的重大突发抉择）
  // =========================================================================
  function buildFateTurningEvent(s) {
    ensureV22State(s);
    const seen = s.flags.seenFateIds || [];
    const notSeen = (id) => !seen.includes(id);
    const markFate = (id) => {
      if (!s.flags.seenFateIds.includes(id)) s.flags.seenFateIds.push(id);
      s.flags.fateCooldown = randInt(4, 7);
    };
    const moveCity = (st, targetKey) => {
      const target = CITY_TIERS.find(c => c.key === targetKey);
      if (!target || target.key === st.city.key) return;
      const oldMult = st.city.salaryMult || 1;
      st.city = target;
      st.flags.cityMoved = true;
      if (st.career.hasJob && !st.career.isRetired) {
        st.career.quarterlySalary = roundInt(st.career.quarterlySalary * clamp(target.salaryMult / oldMult, 0.72, 1.55));
      }
    };

    // 0. 彩票中百万/千万大奖后的专属人生风暴（优先触发一次！）
    if (s.flags.wonJackpot && !s.flags.jackpotEventDone) {
      s.flags.jackpotEventDone = true;
      return {
        isMilestone: true, tone: 'good', logTag: '命运拐点', badge: '👑 命运拐点 · 大奖之后的人生风暴',
        title: '你中彩票超级大奖的消息隐约传开，人生彻底来到十字路口！',
        desc: '银行卡里多出一串耀眼的零！亲戚群开始试探打听，公司老板还在群里催你周末加班——你打算怎么重启人生？',
        choices: [
          {
            title: '戴头套低调领完奖，直接递辞职信提前财务自由！', tag: '潇洒躺赢',
            desc: '告别996与职场PUA！转型自由人环游世界、健身保养、靠股息租金吃一辈子！',
            preview: '转自由人生 · 心态+15 · 健康+6 · 颜值+4',
            run: (st) => {
              if (st.career.hasJob && !st.career.isRetired) enterCareer(st, 'freelance', 2);
              adjustBody(st, { looks: 4, fit: 6 });
              return { tag: '命运拐点', text: '你潇洒把辞职信甩在桌上，从此看海健身做投资，彻底摆脱打工命运！', deltas: applyStatDelta(st, { mood: 15, health: 6, charm: 4 }) };
            }
          },
          {
            title: '深藏不露谁也不告诉，继续低调上班当“扫地僧”', tag: '人间清醒',
            desc: '财不露白最安全！照常打卡领工资，暗中把奖金稳健配置房产与蓝筹红利。',
            preview: '智力+5 · 情商+6 · 零借钱骚扰',
            run: (st) => ({ tag: '命运拐点', text: '你换了辆低调代步车照常挤地铁，没人知道工位上这个平静摸鱼的人已是隐形富豪！', deltas: applyStatDelta(st, { intellect: 5, eq: 6, mood: 8 }) })
          },
          {
            title: '豪气拿出 ¥30万 帮扶至亲，顺势拿剩余奖金大干实业！', tag: '仗义豪杰',
            desc: '回报父母至亲赢得满堂敬重，全家和人脉齐心为你创业护航！',
            preview: '花¥30万 · 父母/伴侣亲密拉满 · 情商+10',
            disabled: s.finance.cash < 300000, disabledTip: '现金需≥30万',
            run: (st) => {
              st.finance.cash -= 300000;
              st.parents.relation = clamp(st.parents.relation + 25, 0, 100);
              if (st.romance.partner) st.romance.partner.affection = clamp(st.romance.partner.affection + 20, 0, 100);
              return { tag: '命运拐点', text: '你妥善安顿好至亲并立下规矩不再乱借，既赢尽口碑又攒足了商界贵人缘！', deltas: applyStatDelta(st, { eq: 10, charm: 6, mood: 10 }) };
            }
          }
        ]
      };
    }

    if (s.age < 7 || (s.flags.fateCooldown || 0) > 0) return null;
    // 每季约 22% 概率撞上改变命运的大拐点
    if (Math.random() > 0.22) return null;

    const candidates = [];
    const b = s.body || { height: 170, weight: 65, looks: 65, fitScore: 50 };
    const sh = getBodyShape(s);

    // 1. 少年期（8-17岁）：星探 / 省体校 / 少年班三大特招改变人生路线！
    if (s.age >= 8 && s.age <= 17 && notSeen('teen_scout')) {
      candidates.push({
        id: 'teen_scout',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '命运拐点', badge: '⚡ 命运拐点 · 少年伯乐特招',
          title: '意想不到的伯乐找上门：给你三条截然不同的成长快车道！',
          desc: `你出众的潜质引起了外界注意（当前颜值 ${b.looks} · 体能 ${b.fitScore} · 智力 ${s.stats.intellect}），家里决定尊重你的选择：`,
          choices: [
            {
              title: '签约星探/少儿MCN拍广告短剧，从小出道攒人气！', tag: '星途启蒙',
              desc: '提前积累巨量镜头感、颜值保养与可观片酬，未来进军顶流网红/演艺圈事半功倍！',
              preview: '现金+¥3.5万 · 颜值+5 · 魅力+8 · 智力-2',
              run: (st) => { st.finance.cash += 35000; adjustBody(st, { looks: 5, style: 6 }); return { tag: '爆红出圈', text: '你接连参演几支爆款广告收获大批小粉丝，银行卡提前躺进 ¥3.5万 片酬！', deltas: applyStatDelta(st, { charm: 8, eq: 4, intellect: -2, mood: 6 }) }; }
            },
            {
              title: '入选省体校/顶级青训营，猛练体格冲击职业体育！', tag: '体育特长',
              desc: '科学营养配专业特训！身高潜力永久拔高、体能健康飙升，成年可走职业体育高薪线！',
              preview: '身高潜力+3cm · 体能+18 · 健康+10 · 颜值+3',
              run: (st) => {
                st.body.adultHeightPot = +Math.min(st.gender === '女' ? 182 : 196, st.body.adultHeightPot + 3.0).toFixed(1);
                st.body.height = getGrowthCurveHeight(st.age, st.gender, st.body.adultHeightPot);
                adjustBody(st, { fit: 18, looks: 3, weightSmart: 'sculpt' });
                return { tag: '命运拐点', text: '半年专业青训让你脱胎换骨！个头猛蹿一大截，成了全校最耀眼的运动男神/女神！', deltas: applyStatDelta(st, { health: 10, charm: 5, mood: 6 }) };
              }
            },
            {
              title: '进入顶尖名校“英才少年班/奥赛集训队”！', tag: '学术神童',
              desc: '直接对接清北教授资源，智力与升学底蕴暴涨，高考降维打击！',
              preview: '智力+10 · 学习力+18 · 现金奖学金+¥1万',
              run: (st) => { st.finance.cash += 10000; st.education.studyEffort = clamp(st.education.studyEffort + 18, 0, 100); return { tag: '命运拐点', text: '与全省最聪明的一群同龄人并肩切磋，你的数理思维直接开启降维打击模式！', deltas: applyStatDelta(st, { intellect: 10, mood: 5 }) }; }
            }
          ]
        })
      });
    }

    // 2. 少年/青年期（7-22岁）：原生家庭惊天巨变（暴富跃迁 OR 家道中落）
    if (s.age >= 7 && s.age <= 22 && notSeen('family_shift')) {
      const isBoom = s.origin.key === 'poor' || s.origin.key === 'working' ? Math.random() < 0.62 : Math.random() < 0.42;
      candidates.push({
        id: 'family_shift',
        build: () => isBoom ? ({
          isMilestone: true, tone: 'good', logTag: '家庭巨变', badge: '⚡ 命运拐点 · 家族逆天改命',
          title: '家里突然迎来了时代大红利：父母事业/老宅一夜爆发！',
          desc: '父母早年押注的小生意意外搭上风口大订单（或祖宅赶上规划补偿），整个家庭的命运齿轮轰然加速！',
          choices: [
            {
              title: '全家果断扩产升级，你顺势接过 ¥25万 成长/投资启动金！', tag: '阶层跃迁',
              desc: '家庭年入与底蕴翻倍，你手里直接多了大笔自主支配本金！',
              preview: '现金+¥25万 · 家底暴涨 · 眼界情商+5',
              run: (st) => {
                st.finance.cash += 250000;
                st.origin.annualIncome = roundInt(st.origin.annualIncome * 2.2);
                st.origin.familyAssets = roundInt(st.origin.familyAssets * 2.4 + 1200000);
                return { tag: '家庭巨变', text: '一夜之间全家告别捉襟见肘！父母把 ¥25万 交给你练手理财，家境跃升一个大台阶！', deltas: applyStatDelta(st, { eq: 5, mood: 12, charm: 3 }) };
              }
            },
            {
              title: '建议父母落袋为安买核心区房产，全家稳健守富', tag: '稳健守成',
              desc: '拒绝盲目扩张，帮父母稳住家业，智力情商大涨且获 ¥8万 奖励！',
              preview: '现金+¥8万 · 家庭资产稳增 · 智力+4 · 情商+5',
              run: (st) => {
                st.finance.cash += 80000;
                st.origin.familyAssets = roundInt(st.origin.familyAssets * 1.9 + 900000);
                return { tag: '家庭巨变', text: '你的清醒建议让全家避开后续盲目加杠杆的坑，稳稳锁住了阶层跃迁！', deltas: applyStatDelta(st, { intellect: 4, eq: 5, mood: 9 }) };
              }
            }
          ]
        }) : ({
          isMilestone: true, tone: 'bad', logTag: '家庭巨变', badge: '⚠️ 命运拐点 · 家道中落考验',
          title: '晴天霹雳：父亲给亲戚做担保踩雷，家中积蓄大幅缩水！',
          desc: '催债电话打到家里，母亲偷偷抹眼泪，原本安稳的家境突然跌入低谷……危机之下，你如何面对？',
          choices: [
            {
              title: '一夜长大！主动省吃俭用兼职分担，磨砺逆商翻盘', tag: '浴火重生',
              desc: '苦难是最好的老师！家底虽缩水，但你的智商、情商与搞钱斗志彻底觉醒！',
              preview: '家底减半 · 智力+6 · 情商+8 · 现金+¥1.5万',
              run: (st) => {
                st.origin.familyAssets = roundInt(st.origin.familyAssets * 0.42);
                st.origin.annualIncome = roundInt(st.origin.annualIncome * 0.72);
                st.finance.cash += 15000;
                st.parents.relation = clamp(st.parents.relation + 15, 0, 100);
                return { tag: '家庭巨变', text: '你擦干眼泪替父母分忧并拼命攒下 ¥1.5万，父母抱着你泣不成声，你的格局远超同龄人！', deltas: applyStatDelta(st, { intellect: 6, eq: 8, mood: -4 }) };
              }
            },
            {
              title: '冷静帮父母梳理债务走法律维权，挽回大半损失！', tag: '硬核破局',
              desc: '用知识和冷静替家止损，展现惊人担当与商业头脑！',
              preview: '止损保住75%家底 · 智力+7 · 情商+6',
              run: (st) => {
                st.origin.familyAssets = roundInt(st.origin.familyAssets * 0.75);
                st.parents.relation = clamp(st.parents.relation + 18, 0, 100);
                return { tag: '家庭巨变', text: '你查清担保漏洞联合律师及时冻结对方资产，成功帮家里保住了大部分家底！', deltas: applyStatDelta(st, { intellect: 7, eq: 6, mood: 3 }) };
              }
            }
          ]
        })
      });
    }

    // 3. 少年举家迁居大城市（6-17岁，非超一线触发）
    if (s.age >= 6 && s.age <= 17 && s.city.key !== 'tier1' && notSeen('child_city_move')) {
      const targetCity = s.city.key === 'new1' ? CITY_TIERS[0] : CITY_TIERS[1];
      candidates.push({
        id: 'child_city_move',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '跨城迁居', badge: '🚄 命运拐点 · 举家迁居大城',
          title: `父母迎来调动良机：全家是否迁往「${targetCity.name}」扎根？`,
          desc: `搬去「${targetCity.name}」意味着更强的教育资源、更高的未来薪资天花板，但生活成本和竞争节奏也会显著提高。`,
          choices: [
            {
              title: `果断举家迁往「${targetCity.name}」，拥抱更大舞台！`, tag: '跃升大城',
              desc: '改变成长城市！眼界、情商与未来职业上限永久拔高！',
              preview: `城市→${targetCity.name} · 智力+4 · 情商+4 · 成就解锁`,
              run: (st) => {
                moveCity(st, targetCity.key);
                st.education.studyEffort = clamp(st.education.studyEffort + 6, 0, 100);
                return { tag: '跨城迁居', text: `一家人拉着行李箱踏上高铁！落户「${targetCity.name}」后，你看到了前所未有的广阔世界！`, deltas: applyStatDelta(st, { intellect: 4, eq: 4, mood: 4 }) };
              }
            },
            {
              title: '留在家乡熟悉圈子安稳成长，陪伴发小与长辈', tag: '安土重迁',
              desc: '远离大城市内卷，保留轻松愉快的童年与强健体魄。',
              preview: '心态+8 · 健康+5 · 父母亲密+6',
              run: (st) => { st.parents.relation = clamp(st.parents.relation + 6, 0, 100); return { text: '你选择守住熟悉的小城烟火气，日子松弛舒心。', deltas: applyStatDelta(st, { mood: 8, health: 5 }) }; }
            }
          ]
        })
      });
    }

    // 4. 青年期（18-26岁）：海外顶级名校留学 Offer 降临！
    if (s.age >= 18 && s.age <= 26 && notSeen('overseas_study')) {
      const selfCost = 220000;
      const canScholar = s.stats.intellect >= 72 || s.education.degreeRank >= 7;
      candidates.push({
        id: 'overseas_study',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '海外留学', badge: '🌍 命运拐点 · 世界名校 Offer',
          title: '邮箱弹出惊喜：QS 前 30 世界顶级名校向你发出录取邀请！',
          desc: '走出国门看世界，拿下海归名校光环将极大提升你的职场天花板、语言能力与全球人脉！',
          choices: [
            {
              title: canScholar ? '凭硬核实力拿下全额奖学金赴海外深造！' : `掏出 ¥22万 积蓄/家里助力自费出国镀金！`, tag: '海归名校',
              desc: '学历阶层直接跃迁，毕业回国（或进外企投行大厂）底薪大幅跃升！',
              preview: `${canScholar ? '全奖免学费!' : '花¥22万'} · 学历跃升 · 智力+8 · 魅力+5 · 薪资+25%`,
              disabled: !canScholar && s.finance.cash < selfCost, disabledTip: '需全奖(智力≥72)或¥22万',
              run: (st) => {
                if (!canScholar) st.finance.cash -= selfCost;
                st.education.level = '海外名校硕士/访问学者';
                st.education.schoolName = pick(['常春藤盟校', '牛剑G5名校', '苏黎世理工', '新加坡国立大学']);
                st.education.degreeRank = Math.max(st.education.degreeRank + 2, 9);
                st.education.hasDegree = true;
                if (st.career.hasJob) st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.25);
                adjustBody(st, { looks: 3, style: 6 });
                return { tag: '海外留学', text: `你背起行囊踏入「${st.education.schoolName}」！几年历练归来气质脱胎换骨，履历金光闪闪！`, deltas: applyStatDelta(st, { intellect: 8, eq: 6, charm: 5, mood: 8 }) };
              }
            },
            {
              title: '婉拒出国，深耕国内本土黄金机会与人脉圈', tag: '扎根本土',
              desc: '省下巨额留学费用，提前攒工作资历和投资本金！',
              preview: '现金+¥3万 · 情商+4 · 稳健推进',
              run: (st) => { st.finance.cash += 30000; return { text: '你把原本计划留学的精力和资源全部投入本土实战，反手拿下 ¥3万 奖金/项目费！', deltas: applyStatDelta(st, { eq: 4, mood: 4 }) }; }
            }
          ]
        })
      });
    }

    // 5. 全年龄网红爆火事件（16-46岁）：颜值/才艺一夜破千万播放改写职业！
    if (s.age >= 16 && s.age <= 46 && notSeen('viral_overnight')) {
      const lookBoost = b.looks >= 75 || s.stats.charm >= 72;
      candidates.push({
        id: 'viral_overnight',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '爆红出圈', badge: '🎬 命运拐点 · 一夜爆红千万播放',
          title: `你随手发的一条${lookBoost ? '高颜值日常' : '犀利整活'}视频冲上全网热榜第一！`,
          desc: '一夜暴涨 80 万粉丝！顶级 MCN 机构连夜飞来递上签约合同，几十个品牌方私信排队询价——要不要彻底改行？',
          choices: [
            {
              title: 'All in 流量！直接签约转型「自媒体/演艺顶流赛道」+ 拿 ¥28万 签约费！', tag: '改行顶流',
              desc: '彻底告别朝九晚五！直接空降百万粉头部网红职级，开启名利双收星途！',
              preview: '现金+¥28万 · 转自媒体Lv3 · 魅力+10 · 颜值+4',
              disabled: s.age < 18, disabledTip: '需满18岁签约全职',
              run: (st) => {
                st.finance.cash += 280000;
                st.stage = 'work';
                enterCareer(st, 'media', 2);
                adjustBody(st, { looks: 4, style: 8 });
                return { tag: '爆红出圈', text: '你签下重磅合同正式出道！¥28万 签约费到账，从普通人一夜跃升为百万粉大V！', deltas: applyStatDelta(st, { charm: 10, eq: 6, mood: 12 }) };
              }
            },
            {
              title: '保持清醒不辞职，顺势接一波优质商单落袋 ¥12万', tag: '副业暴击',
              desc: '主业副业两手抓！不赌流量红利期，先拿真金白银最香！',
              preview: '现金+¥12万 · 魅力+5 · 情商+4',
              run: (st) => { st.finance.cash += 120000; return { tag: '爆红出圈', text: '你稳稳接下三条大牌推广狂赚 ¥12万，转头继续安心搞自己的主业！', deltas: applyStatDelta(st, { charm: 5, eq: 4, mood: 8 }) }; }
            },
            {
              title: '趁巅峰高价转让账号矩阵，一口气套现 ¥36万 退网清净', tag: '高位套现',
              desc: '深谙“花无百日红”，把泼天流量一次性换成无风险现金！',
              preview: '现金+¥36万 · 智力+4 · 心态+8',
              run: (st) => { st.finance.cash += 360000; return { tag: '爆红出圈', text: '教科书级高位离场！你把账号矩阵卖出 ¥36万，转身去股海与楼市钱生钱！', deltas: applyStatDelta(st, { intellect: 4, mood: 8 }) }; }
            }
          ]
        })
      });
    }

    // 6. 成年跨城迁徙大抉择（24-54岁：逃离北上广 vs 逆势闯一线）
    if (s.age >= 24 && s.age <= 54 && !s.career.isRetired && notSeen('adult_city_move')) {
      const inTop = s.city.key === 'tier1';
      const target = inTop ? pick([CITY_TIERS[1], CITY_TIERS[2]]) : CITY_TIERS[0];
      candidates.push({
        id: 'adult_city_move',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '跨城迁居', badge: '🚄 命运拐点 · 人生大迁徙',
          title: inTop
            ? `逃离北上广？「${target.name}」向你抛出高性价比安居与职位邀约！`
            : `逆流向上！头部平台邀请你赴「${target.name}」闯荡翻倍年薪！`,
          desc: inTop
            ? '大城市节奏拉满、房价高耸；去二线/新一线降维生活，不仅幸福感飙升，还能拿到一笔安家补贴！'
            : '留在小城安逸但天花板肉眼可见；去超一线拼一把，薪资天花板、人脉密度与眼界将彻底打开！',
          choices: [
            {
              title: inTop ? `果断迁居「${target.name}」，开启松弛高质量人生！` : `背水一战闯荡「${target.name}」，搏一个锦绣前程！`,
              tag: '改换城市',
              desc: inTop ? '领 ¥12万 人才安家费，生活成本大降，健康心态双丰收！' : '薪资暴涨约45%，进入全国最顶级事业与财富竞技场！',
              preview: inTop ? `城市→${target.name} · +¥12万 · 健康+8 · 心态+12` : `城市→${target.name} · 薪资大涨 · 情商+6 · 智力+4`,
              run: (st) => {
                moveCity(st, target.key);
                if (inTop) {
                  st.finance.cash += 120000;
                  adjustBody(st, { fit: 6, looks: 3 });
                  return { tag: '跨城迁居', text: `你告别高耸写字楼定居「${target.name}」，领到 ¥12万 安家费，每天多睡两小时整个人都容光焕发！`, deltas: applyStatDelta(st, { health: 8, mood: 12 }) };
                }
                return { tag: '跨城迁居', text: `你拉着行李箱杀入「${target.name}」！更广阔的平台和成倍增长的收入让你热血沸腾！`, deltas: applyStatDelta(st, { eq: 6, intellect: 4, mood: 6, health: -3 }) };
              }
            },
            {
              title: '扎根现有城市不动摇，深耕本地既有资源', tag: '坚守阵地',
              desc: '熟悉的地方有人脉与退路，稳扎稳打同样能活出精彩。',
              preview: '情商+3 · 心态+4',
              run: (st) => ({ text: '你婉拒了异地邀约，决定在熟悉的城市把基本盘做深做透。', deltas: applyStatDelta(st, { eq: 3, mood: 4 }) })
            }
          ]
        })
      });
    }

    // 7. 跨界贵人空降破格提拔（25-48岁在职）
    if (s.age >= 25 && s.age <= 48 && s.career.hasJob && !s.career.isRetired && notSeen('vip_poach')) {
      const altTracks = ['tech', 'pro', 'gov', 'media'].filter(id => id !== s.career.trackId);
      const t1 = CAREER_TRACKS[altTracks[0] || 'pro'];
      const t2 = CAREER_TRACKS[altTracks[1] || 'gov'];
      candidates.push({
        id: 'vip_poach',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '职业转轨', badge: '💼 命运拐点 · 贵人破格空降',
          title: '一次关键场合表现惊艳，两位跨界大佬同时向你抛来破格重用橄榄枝！',
          desc: '机会稍纵即逝：你可以借这股东风直接跨行跃升管理层，也可以留在原单位借机谈成升职加薪！',
          choices: [
            {
              title: `空降「${t1.name}」中高层 + 领 ¥15万 签字费！`, tag: '跨界腾飞',
              desc: `直接跳槽进入「${t1.name}」并破格定级，彻底切换事业轨道！`,
              preview: `转${t1.name} · 签字费+¥15万 · 情商+5`,
              run: (st) => {
                st.finance.cash += 150000;
                enterCareer(st, t1.id, Math.min(t1.levels.length - 2, Math.max(2, st.career.level + 1)));
                return { tag: '职业转轨', text: `你果断跨界空降「${st.career.title}」，¥15万 签字费到账，职场身价瞬间飙升！`, deltas: applyStatDelta(st, { eq: 5, mood: 9, charm: 3 }) };
              }
            },
            {
              title: `接受人才引进转入「${t2.name}」核心骨干岗！`, tag: '换轨进阶',
              desc: `走绿色通道直接入职「${t2.name}」中坚职级，省去多年熬资历！`,
              preview: `转${t2.name} · 破格定级 · 心态+7`,
              run: (st) => {
                enterCareer(st, t2.id, Math.min(t2.levels.length - 2, Math.max(2, st.career.level)));
                return { tag: '职业转轨', text: `人才引进绿色通道审批通过！你顺利出任「${st.career.title}」，开启全新篇章！`, deltas: applyStatDelta(st, { mood: 7, eq: 4 }) };
              }
            },
            {
              title: '拿外部 Offer 找现老板摊牌，原地涨薪22% + 升职！', tag: '原地封神',
              desc: '不折腾不冒跨行风险，把外部筹码直接兑现为现有职位的加薪升职！',
              preview: '现职季薪+22% · 绩效拉满 · 稳健双赢',
              run: (st) => {
                st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.22);
                st.career.performance = 92;
                return { tag: '职场晋升', text: '老板连夜挽留直接给你加薪22%并委以重任，稳坐团队核心头把交椅！', deltas: applyStatDelta(st, { mood: 8, eq: 4 }) };
              }
            }
          ]
        })
      });
    }

    // 8. 百年难遇时代黑天鹅风口（22-56岁）
    if (s.age >= 22 && s.age <= 56 && s.finance.cash >= 60000 && notSeen('era_windfall')) {
      const bigBet = roundInt(clamp(s.finance.cash * 0.45, 50000, 1500000));
      const smallBet = roundInt(clamp(s.finance.cash * 0.12, 15000, 300000));
      candidates.push({
        id: 'era_windfall',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '命运拐点', badge: '🔥 命运拐点 · 十年一遇时代风口',
          title: '全球爆发颠覆性技术浪潮（早期算力/新能源核心资产）！',
          desc: '全网争论不休：一半人骂它是史诗级泡沫，另一半人说它是十年一遇的改命船票。你押不押？',
          choices: [
            {
              title: `重仓梭哈 ${fmtMoneyShort(bigBet)} 搏一次阶层跨越！`, tag: '豪赌改命',
              desc: '高风险超高赔率！42%概率暴赚 3.6~6.2 倍一夜改命，58%概率腰斩重伤！',
              preview: `投入${fmtMoneyShort(bigBet)} · 42%狂赚4~6倍 / 58%亏75%`,
              run: (st) => {
                st.finance.cash -= bigBet;
                const winProb = 0.42 + (st.stats.intellect >= 78 ? 0.08 : 0) + (hasTalent(st, 'stock_sense') ? 0.08 : 0);
                if (Math.random() < winProb) {
                  const mult = rand(3.6, 6.2);
                  const ret = roundInt(bigBet * mult);
                  st.finance.cash += ret;
                  st.finance.realizedInvestProfit += (ret - bigBet);
                  return { tag: '天降横财', text: `史诗级暴击！！风口彻底引爆，你的 ${fmtMoney(bigBet)} 直接膨胀为 ${fmtMoney(ret)}，一键跨越阶层！`, deltas: applyStatDelta(st, { mood: 16, eq: 4 }) };
                }
                const back = roundInt(bigBet * 0.25);
                st.finance.cash += back;
                st.finance.realizedInvestProfit -= (bigBet - back);
                return { tag: '危机考验', text: `泡沫刺破惨烈腰斩！清仓仅收回 ${fmtMoney(back)}，痛失 ${fmtMoney(bigBet - back)}，这堂课刻骨铭心。`, deltas: applyStatDelta(st, { mood: -12, intellect: 4 }) };
              }
            },
            {
              title: `轻仓配置 ${fmtMoneyShort(smallBet)} 参与见证时代，亏赚都睡得着`, tag: '理性博弈',
              desc: '48%概率翻 3~4 倍小发一笔，亏了也伤不到筋骨。',
              preview: `投入${fmtMoneyShort(smallBet)} · 稳健博高赔率`,
              run: (st) => {
                st.finance.cash -= smallBet;
                if (Math.random() < 0.48) {
                  const ret = roundInt(smallBet * rand(2.8, 4.2));
                  st.finance.cash += ret;
                  st.finance.realizedInvestProfit += (ret - smallBet);
                  return { tag: '意外奇遇', text: `精准落袋！轻仓博弈收获 ${fmtMoney(ret)}，不贪心反而赚得最踏实！`, deltas: applyStatDelta(st, { mood: 9, intellect: 3 }) };
                }
                const back = roundInt(smallBet * 0.4);
                st.finance.cash += back;
                return { text: `风口回撤，收回 ${fmtMoney(back)} 及时止损，毫发无伤。`, deltas: applyStatDelta(st, { mood: -2, intellect: 2 }) };
              }
            },
            {
              title: '绝不赚认知之外的钱，捂紧钱包旁观吃瓜', tag: '价值定力',
              desc: '零风险，守住本金就是跑赢90%的人。',
              preview: '心态+5 · 智力+2',
              run: (st) => ({ text: '你淡定喝着茶看市场大起大落，心态稳得像老法师。', deltas: applyStatDelta(st, { mood: 5, intellect: 2 }) })
            }
          ]
        })
      });
    }

    // 9. 老宅挖宝 / 神秘遗产抉择（20-75岁）
    if (s.age >= 20 && s.age <= 75 && notSeen('ancestor_treasure')) {
      candidates.push({
        id: 'ancestor_treasure',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '天降横财', badge: '🏺 命运拐点 · 神秘祖传孤品',
          title: '老家祖宅翻修时，工人竟在夹墙里挖出一个密封樟木箱！',
          desc: '经权威专家初步鉴定，里面竟藏着几件品相极佳的清末古籍字画与金银老物件，估值不菲！',
          choices: [
            {
              title: '委托正规顶级拍卖行公开拍出，直接变现改善人生！', tag: '巨款落袋',
              desc: '合法合规公开拍卖，一次性进账 ¥65万~¥180万！',
              preview: '现金+¥65万~180万 · 心态+12',
              run: (st) => {
                const gain = roundInt(rand(650000, 1800000));
                st.finance.cash += gain;
                return { tag: '天降横财', text: `拍卖会现场竞价激烈！扣除佣金后净落袋 ${fmtMoney(gain)}，人生瞬间多了一座靠山！`, deltas: applyStatDelta(st, { mood: 12, charm: 3 }) };
              }
            },
            {
              title: '慷慨捐献给市博物馆，换取荣誉表彰与顶级社会声望！', tag: '名垂青史',
              desc: '获颁荣誉奖状与 ¥15万 奖金，声望、情商与魅力暴涨，仕途商界全面开绿灯！',
              preview: '现金+¥15万 · 情商+10 · 魅力+10 · 绩效拉满',
              run: (st) => {
                st.finance.cash += 150000;
                if (st.career.hasJob) st.career.performance = 100;
                return { tag: '命运拐点', text: '你的义举登上当地头版新闻！博物馆设立了家族铭牌，各界名流纷纷主动结交！', deltas: applyStatDelta(st, { eq: 10, charm: 10, mood: 14 }) };
              }
            },
            {
              title: '请专家修复后作为传家宝珍藏，传承家族文脉', tag: '诗礼传家',
              desc: '全家人倍感自豪，父母伴侣与子女关系大幅升温！',
              preview: '心态+10 · 智力+4 · 家庭亲密全涨',
              run: (st) => {
                if (st.romance.partner) st.romance.partner.affection = clamp(st.romance.partner.affection + 10, 0, 100);
                for (const c of st.children) c.bond = clamp(c.bond + 10, 0, 100);
                return { text: '修复好的传家珍品挂在书房，整个家族多了一份厚重与体面。', deltas: applyStatDelta(st, { mood: 10, intellect: 4, charm: 4 }) };
              }
            }
          ]
        })
      });
    }

    // 10. 突发性重病/过劳鬼门关警报（30-66岁，尤其肥胖或低健康易触发）
    if (s.age >= 30 && s.age <= 66 && (s.stats.health <= 64 || sh.key === 'fat' || sh.key === 'obese') && notSeen('health_wakeup')) {
      candidates.push({
        id: 'health_wakeup',
        build: () => ({
          isMilestone: true, tone: 'bad', logTag: '意外事故', badge: '🏥 命运拐点 · 鬼门关健康警报',
          title: '深夜胸口剧痛紧急送进抢救室：医生下达“改变生活方式”最后通牒！',
          desc: `多年透支与体态失衡（当前健康 ${s.stats.health} · 体型「${sh.label}」）终于爆发！挺过这一关后，你决定如何改写后半生？`,
          choices: [
            {
              title: '花 ¥6万 顶级专家根治 + 痛下决心彻底重启健康人生！', tag: '脱胎换骨',
              desc: '戒熬夜戒暴食疯狂健身！体重直接怒降 6kg、体能飙升、健康大幅回血！',
              preview: '花¥6万 · 健康+18 · 体重-6kg · 体能+16 · 颜值+5',
              disabled: s.finance.cash < 60000, disabledTip: '需医疗康养费¥6万',
              run: (st) => {
                st.finance.cash -= 60000;
                adjustBody(st, { weightDelta: -6.0, fit: 16, looks: 5 });
                return { tag: '命运拐点', text: '死里逃生让你彻底看透！出院后坚持早睡健身控饮食，半年暴瘦一圈宛若新生！', deltas: applyStatDelta(st, { health: 18, mood: 10 }) };
              }
            },
            {
              title: '医保治疗出院后主动降薪换清闲岗位，把命放在第一位', tag: '保命转型',
              desc: '退出高压内卷，转入更平衡的工作节奏，健康与心态双回升！',
              preview: '花¥1.2万 · 健康+12 · 心态+9 · 告别高压',
              run: (st) => {
                st.finance.cash -= 12000;
                adjustBody(st, { weightDelta: -3.2, fit: 8 });
                if (st.career.hasJob && !st.career.isRetired && (st.career.trackId === 'tech' || st.career.trackId === 'pro')) {
                  enterCareer(st, 'industry', Math.min(2, st.career.level));
                }
                return { tag: '命运拐点', text: '你卸载了半夜夺命连环Call的工作群，换了份朝九晚五的踏实活，血压终于恢复正常！', deltas: applyStatDelta(st, { health: 12, mood: 9 }) };
              }
            },
            {
              title: '拿完药咬牙硬扛继续拼命赚钱', tag: '透支拼命',
              desc: '短期保住了收入，但身体埋下严重隐患！',
              preview: '省钱 · 健康-10 · 颜值-4',
              run: (st) => { adjustBody(st, { looks: -4, fit: -8 }); return { text: '你强撑着回到工位，脸色蜡黄让同事看了都揪心。', deltas: applyStatDelta(st, { health: -10, mood: -6 }) }; }
            }
          ]
        })
      });
    }

    // 11. 中年35+行业AI洗牌危机（34-52岁在职）
    if (s.age >= 34 && s.age <= 52 && s.career.hasJob && !s.career.isRetired && s.career.trackId !== 'gov' && notSeen('ai_shakeup')) {
      candidates.push({
        id: 'ai_shakeup',
        build: () => ({
          isMilestone: true, tone: 'bad', logTag: '危机考验', badge: '⚡ 命运拐点 · 行业AI大洗牌',
          title: '时代车轮呼啸而来：AI 自动化重塑了你所在行业半数岗位！',
          desc: '公司宣布重组架构，老旧经验不再吃香。是趁机拿高额补偿华丽转身，还是疯狂进化拥抱新时代？',
          choices: [
            {
              title: '拿丰厚转型补贴，顺势创立一家「AI+行业」轻资产公司！', tag: '顺势创业',
              desc: '既然打不过就加入！免费获得政策创业扶持，直接开启老板人生！',
              preview: '现金+¥18万 · 免费创办一家AI新公司 · 智力+4',
              run: (st) => {
                st.finance.cash += 180000;
                const aiTpl = STARTUP_CATALOG.find(x => x.id === 'ai_app') || STARTUP_CATALOG[0];
                if (aiTpl && st.finance.ventures.length < 5) {
                  st.finance.ventures.push({
                    id: uid(), templateId: aiTpl.id, name: `${st.name[0]}氏智创科技`, industry: aiTpl.industry,
                    stage: 0, equity: 100, valuation: roundInt(aiTpl.cost * 1.4), quarterlyBurn: aiTpl.burn,
                    quarterlyRev: roundInt(aiTpl.cost * 0.16), growthCap: aiTpl.cap, isIPO: false, ageQuarters: 0, marketingBoost: 0
                  });
                }
                enterCareer(st, 'freelance', 1);
                return { tag: '创业启航', text: '你拿着 ¥18万 补偿金与园区孵化补贴顺势创业，从打工人华丽转身成为AI赛道创始人！', deltas: applyStatDelta(st, { intellect: 4, eq: 4, mood: 7 }) };
              }
            },
            {
              title: '啃下AI前沿认证，逆袭成为部门AI转型总负责人！', tag: '进化升级',
              desc: '用魔法打败魔法！成为新架构核心受益人，直接涨薪20%！',
              preview: '季薪+20% · 智力+6 · 绩效拉满 · 健康-3',
              run: (st) => {
                st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.20);
                st.career.performance = 90;
                return { tag: '职场晋升', text: '你连熬三个月把AI工作流落地全公司，不仅没被裁反而连升一级！', deltas: applyStatDelta(st, { intellect: 6, mood: 8, health: -3 }) };
              }
            },
            {
              title: '拿补偿金上岸体制/国企稳岗，彻底告别职场年龄焦虑', tag: '稳字当头',
              desc: '拿一笔补偿后顺利转轨体制国企，高枕无忧直到退休！',
              preview: '现金+¥10万 · 转入体制轨 · 心态+8',
              run: (st) => {
                st.finance.cash += 100000;
                enterCareer(st, 'gov', Math.min(2, st.career.level));
                return { tag: '职业转轨', text: '手握 ¥10万 补偿外加国企铁饭碗，从此夜夜安枕无忧！', deltas: applyStatDelta(st, { mood: 8, health: 4 }) };
              }
            }
          ]
        })
      });
    }

    // 12. 已婚专属：伴侣提出夫妻合伙创业 / 感情大考验（25-54岁已婚）
    if (s.age >= 25 && s.age <= 54 && s.romance.status === 'married' && s.romance.partner && notSeen('marriage_turn')) {
      const p = s.romance.partner;
      candidates.push({
        id: 'marriage_turn',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '伴侣大事', badge: '❤️ 命运拐点 · 夫妻重大抉择',
          title: `${p.name}深夜促膝长谈：“攒了这么多年经验，咱俩一起单干开店/创业吧！”`,
          desc: `${p.name}看中一个非常靠谱的消费品牌机会，想拿出家庭 ¥15万 积蓄夫妻档携手一搏。`,
          choices: [
            {
              title: '夫妻同心其利断金！支持 ¥15万 一起开启夫妻店/实业！', tag: '强强联手',
              desc: '直接收获一家高收益盈利实体店，夫妻感情与家庭被动收入一起起飞！',
              preview: '花¥15万 · 喜提优质实体店 · 感情+15 · 支持+10',
              disabled: s.finance.cash < 150000, disabledTip: '需现金¥15万',
              run: (st) => {
                st.finance.cash -= 150000;
                const tpl = ENTITY_CATALOG.find(e => e.id === 'coffee') || ENTITY_CATALOG[2];
                if (tpl) {
                  st.finance.entities.push({
                    id: uid(), templateId: tpl.id, name: `${p.name[0]}&${st.name[0]}夫妻${tpl.name.slice(0, 6)}`,
                    cost: 150000, marketValue: 220000, baseProfit: roundInt(tpl.baseProfit * 1.35),
                    risk: tpl.risk * 0.8, level: 2, ageQuarters: 0, strategy: 'balanced'
                  });
                }
                p.affection = clamp(p.affection + 15, 0, 100);
                p.support = clamp(p.support + 10, 0, 100);
                return { tag: '伴侣大事', text: '夫妻齐心红红火火！小店刚开业就天天排长队，成了街坊最羡慕的神仙伴侣！', deltas: applyStatDelta(st, { mood: 11, eq: 5 }) };
              }
            },
            {
              title: '理性算账劝住风险，改用 ¥3万 小成本试水副业', tag: '稳中求进',
              desc: '既尊重伴侣梦想，又守住家庭安全垫，小试牛刀赚了第一波钱！',
              preview: '现金+¥4.5万 · 感情+8 · 智力+3',
              run: (st) => {
                st.finance.cash += 45000;
                p.affection = clamp(p.affection + 8, 0, 100);
                return { text: '你的理性规划让伴侣心服口服，小成本副业首季就净赚 ¥4.5万！', deltas: applyStatDelta(st, { intellect: 3, eq: 4, mood: 7 }) };
              }
            },
            {
              title: '坚决反对爆发激烈冷战，双方三观裂痕显现', tag: '危机四伏',
              desc: '固执己见伤了感情，若处理不当甚至可能影响婚姻！',
              preview: '感情-16 · 心态-6 · 省下资金',
              run: (st) => {
                p.affection = clamp(p.affection - 16, 0, 100);
                return { text: '一场激烈争吵让家里冷清了整整一个月，你意识到沟通比讲道理更重要。', deltas: applyStatDelta(st, { mood: -6 }) };
              }
            }
          ]
        })
      });
    }

    // 13. 银发第二春（58-88岁退休/中晚年）：移居康养海滨 / 高薪返聘 / 邂逅黄昏恋！
    if (s.age >= 58 && s.age <= 88 && notSeen('silver_spring')) {
      const canTwilightLove = !s.romance.partner;
      candidates.push({
        id: 'silver_spring',
        build: () => ({
          isMilestone: true, tone: 'good', logTag: '命运拐点', badge: '🌅 命运拐点 · 银发第二春',
          title: '人生下半场同样精彩！三扇崭新的黄金晚年之门在你面前敞开：',
          desc: '前半生为学业、工作和家庭奔波，如今阅尽千帆，你可以彻底按自己心意重写晚年剧本！',
          choices: [
            {
              title: '卖掉寒冬焦虑，迁居温暖海滨/山水宜居城康养长寿！', tag: '康养迁居',
              desc: '换个气候温润的宜居城市慢生活，健康暴涨、颜值年轻五岁，冲击百岁人瑞！',
              preview: '移居宜居城 · 健康+12 · 颜值+5 · 心态+12',
              run: (st) => {
                moveCity(st, 'tier2');
                adjustBody(st, { looks: 5, fit: 10 });
                return { tag: '跨城迁居', text: '每天推窗看山看海、散步喝茶，老友视频见了都惊呼你越活越年轻！', deltas: applyStatDelta(st, { health: 12, mood: 12 }) };
              }
            },
            ...(canTwilightLove ? [{
              title: '在老年大学/旅居团邂逅知己，勇敢牵手浪漫黄昏恋！', tag: '夕阳挚爱',
              desc: '老来有伴不孤单！结识一位性格温和、退休金丰厚的知心伴侣共度余生！',
              preview: '喜结黄昏良缘 · 心态+15 · 健康+6',
              run: (st) => {
                const tg = st.gender === '男' ? '女' : '男';
                st.romance.status = 'married';
                st.romance.marriedQuarters = 1;
                st.romance.partner = {
                  id: uid(), name: randomFullName(tg), gender: tg, age: clamp(st.age + randInt(-4, 2), 55, 84),
                  job: pick(['退休大学教授', '退休三甲医生', '退休国企高管', '书画名家']),
                  beauty: randInt(68, 86), height: tg === '女' ? randInt(158, 170) : randInt(170, 182),
                  familyKey: 'welloff', familyLabel: '书香养老家庭', familyDesc: '儿女独立无负担，退休金充裕。', familyAid: 0,
                  quarterlyIncome: roundInt(rand(18000, 36000)), support: randInt(82, 96),
                  personalityKey: 'gentle', personality: '温柔知性', personalityDesc: '互相照料，琴瑟和鸣。',
                  source: '老年大学知己', affection: 86, health: randInt(76, 92)
                };
                return { tag: '步入婚姻', text: `缘分妙不可言！你与「${st.romance.partner.name}」一见如故携手领证，从此散步下棋旅游都有知心人相伴！`, deltas: applyStatDelta(st, { mood: 15, health: 6 }) };
              }
            }] : []),
            {
              title: '老骥伏枥！接受顶级机构高薪返聘任终身荣誉顾问', tag: '余热生辉',
              desc: '凭半生绝学指点江山，每季多领丰厚顾问费，精气神丝毫不输年轻人！',
              preview: '现金+¥16万 · 养老金+12% · 智力+5',
              run: (st) => {
                st.finance.cash += 160000;
                st.career.quarterlyPension = roundInt(Math.max(12000, st.career.quarterlyPension) * 1.12);
                return { tag: '命运拐点', text: '姜还是老的辣！你受聘出任终身荣誉顾问，首笔 ¥16万 酬劳到账，威望享誉业内！', deltas: applyStatDelta(st, { intellect: 5, mood: 9, charm: 4 }) };
              }
            }
          ]
        })
      });
    }

    if (!candidates.length) return null;
    const chosen = pick(candidates);
    markFate(chosen.id);
    return chosen.build();
  }

  function buildRegularQuarterChoices(s) {
    const season = SEASON_TAG[s.quarter];

    // v3.0 优先检测重大命运拐点事件（改变城市/职业/家境/生活方向！）
    const fateEv = buildFateTurningEvent(s);
    if (fateEv) return fateEv;

    // 0-5岁 婴幼儿/幼儿园突发奇遇与意外
    if (s.age < 6 && Math.random() < 0.24) {
      return pick([
        {
          isMilestone: false, tone: 'good', logTag: '意外奇遇', badge: '🎈 童年奇遇·萌娃出圈',
          title: s.age < 3 ? '周岁抓周/亲友聚会：大家都在围观你抓什么！' : '幼儿园六一才艺大赛：老师推你上台当领衔小主角！',
          desc: s.age < 3 ? '红布上摆着算盘、毛笔、听诊器、小足球和金币，长辈们满怀期待……' : '台下坐满家长和本地电视台记者，你打算怎么表现？',
          choices: [
            { title: s.age < 3 ? '一把抓起小算盘和金元宝！' : '落落大方即兴朗诵+翻跟头惊艳全场！', tag: '自带光环', desc: '逗得全家/全场哈哈大笑，直接拿红包和奖杯！', preview: '现金+¥3,000 · 魅力+5 · 情商+3', run: (st) => { st.finance.cash += 3000; return { text: '长辈/观众疯狂鼓掌夸你天生机灵，当场喜提 ¥3,000 大红包/奖金！', deltas: applyStatDelta(st, { charm: 5, eq: 3, mood: 6 }) }; } },
            { title: s.age < 3 ? '抱起绘本和毛笔认真端详' : '稳稳弹完一整首钢琴曲拿一等奖', tag: '小小学霸', desc: '从小就显露出超群专注力与聪明劲儿！', preview: '智力+6 · 心态+4', run: (st) => ({ text: '评委与家人一致赞叹你专注力惊人，未来可期！', deltas: applyStatDelta(st, { intellect: 6, mood: 4 }) }) },
            { title: s.age < 3 ? '推开东西满屋撒欢疯跑' : '害羞躲到幕后和小伙伴偷吃糖果', tag: '快乐至上', desc: '不为面子受累，童年健康开心最重要！', preview: '健康+5 · 心态+6', run: (st) => ({ text: '你无拘无束笑得最灿烂，体质和心态稳稳提升！', deltas: applyStatDelta(st, { health: 5, mood: 6 }) }) }
          ]
        },
        {
          isMilestone: false, tone: 'bad', logTag: '意外事故', badge: '🏥 童年意外·换季高烧',
          title: '换季流感来袭：你突发39.5℃高烧咳嗽不止！',
          desc: '夜里爸妈急得团团转，连夜抱着你赶到儿童医院，医生给出调理方案。',
          choices: [
            { title: '走特需儿科专家+住院彻底调理', tag: '精心呵护', desc: '家里掏点医药费，请最好医生把底子养回来。', preview: '健康+4 · 心态+2', run: (st) => { const fee = Math.min(st.finance.cash, 2000); if (fee > 0) st.finance.cash -= fee; return { text: '在专家悉心治疗下很快康复，反而养出了更强的抵抗力！', deltas: applyStatDelta(st, { health: 4, mood: 2 }) }; } },
            { title: '普通门诊挂水吃药按时休养', tag: '常规治疗', desc: '折腾了一周，瘦了一小圈。', preview: '健康-3 · 心态-2', run: (st) => ({ text: '打针哭得惊天动地，好在吃药一周后总算退烧恢复了活蹦乱跳。', deltas: applyStatDelta(st, { health: -3, mood: -2 }) }) },
            { title: '害怕打针躲被窝硬扛', tag: '折腾受罪', desc: '拖成了轻微支气管炎，折腾了半个月！', preview: '健康-6 · 心态-4', run: (st) => ({ text: '拖了两天还是被爸妈按去医院雾化，吃尽苦头后发誓以后乖乖穿衣！', deltas: applyStatDelta(st, { health: -6, mood: -4 }) }) }
          ]
        }
      ]);
    }

    // 0-2岁 婴幼儿（动态卡池不重复）
    if (s.age < 3) {
      return drawNonRepeatingStageEvent(s, 'infant', 'infant', `${s.age}岁·婴幼儿`,
        pick(['你在客厅爬行垫上探索世界，父母满眼都是你的小动作。', '小区树荫下，大人们围着你夸长得机灵，这个季度怎么成长？', '吃饱睡足长身体，早教启蒙、体格锻炼与长辈互动任你安排！']), 3);
    }

    // 3-5岁 幼儿园（动态卡池不重复）
    if (s.age < 6) {
      return drawNonRepeatingStageEvent(s, 'kindergarten', 'kindergarten', `${s.age}岁·幼儿园`,
        `就读于${s.education.schoolName} · ${season}季时光飞逝，放学和周末怎么安排最精彩？`, 4);
    }

    // 6-14岁 小学/初中（含好坏随机校园奇遇与意外事件 + 动态非重复行动卡池）
    if (s.age < 15) {
      const isMid = s.age >= 12;
      if (!isMid && Math.random() < 0.24) {
        return pick([
          {
            isMilestone: false, tone: 'good', logTag: '意外奇遇', badge: '✨ 小学奇遇·拾金不昧',
            title: '放学路过公园长椅，你捡到一个鼓鼓囊囊的钱包！',
            desc: '打开一看里面有好几千现金和重要证件，周围暂时没人，你怎么处理？',
            choices: [
              { title: '原地等失主/交给警察叔叔！', tag: '拾金不昧', desc: '失主感动得送来锦旗和感谢红包，全校升旗仪式通报表扬！', preview: '现金+¥2,000 · 魅力+4 · 情商+4 · 心态+6', run: (st) => { st.finance.cash += 2000; return { text: '失主激动得连声道谢并给学校送来锦旗，还硬塞了 ¥2,000 奖学金给你！', deltas: applyStatDelta(st, { charm: 4, eq: 4, mood: 6 }) }; } },
              { title: '交给班主任发校园群找失主', tag: '稳妥机灵', desc: '既安全又妥当，老师把你树为班里榜样！', preview: '情商+4 · 智力+2 · 心态+4', run: (st) => ({ text: '半小时就联系上了焦急的失主，老师当众夸你又机智又善良！', deltas: applyStatDelta(st, { eq: 4, intellect: 2, mood: 4 }) }) },
              { title: '偷偷塞进书包拿去买限量球星卡', tag: '贪小失大', desc: '监控拍得清清楚楚！大概率被家长和警察找上门……', preview: '被查出心态-8 · 信用教训', run: (st) => ({ text: '次日失主顺着监控找到家里，你被爸妈狠狠教育了一顿，从此牢记君子爱财取之有道。', deltas: applyStatDelta(st, { mood: -8, eq: -2 }) }) }
            ]
          },
          {
            isMilestone: false, tone: 'bad', logTag: '意外事故', badge: '⚠️ 小学意外·操场风波',
            title: '课间追逐打闹，不小心把同桌的新眼镜碰碎了！',
            desc: '同桌急得快哭了，周围同学围成一圈看热闹，班主任正朝这边走来……',
            choices: [
              { title: '立刻诚恳道歉并拿出零花钱主动赔偿', tag: '敢作敢当', desc: '不仅化干戈为玉帛，还赢得老师和同桌一家极大好感！', preview: '情商+5 · 魅力+3 · 现金-¥800', run: (st) => { const fee = Math.min(st.finance.cash, 800); st.finance.cash -= fee; return { text: '你的担当让同桌破涕为笑，两人反倒成了形影不离的铁哥们！', deltas: applyStatDelta(st, { eq: 5, charm: 3, mood: 3 }) }; } },
              { title: '赶紧找爸妈沟通说明情况，两家礼貌和解', tag: '理性处理', desc: '大人们很快协商妥当，自己也吸取了教训。', preview: '情商+2 · 心态+1', run: (st) => ({ text: '双方家长客客气气把事解决了，你以后在教室走廊再也不疯跑了。', deltas: applyStatDelta(st, { eq: 2, mood: 1 }) }) },
              { title: '嘴硬推卸责任说是对方自己撞上来的', tag: '逃避担当', desc: '被班主任调监控拆穿，全班通报批评！', preview: '心态-6 · 情商-3', run: (st) => ({ text: '谎言很快被拆穿，喜提检讨书一千字，同桌整整一学期没理你。', deltas: applyStatDelta(st, { mood: -6, eq: -3 }) }) }
            ]
          }
        ]);
      }
      if (isMid && Math.random() < 0.26) {
        return pick([
          {
            isMilestone: false, logTag: '意外奇遇', badge: '校园插曲·青春记忆', title: '周末死党约你去球场打半场 / 偷偷去网吧开黑',
            desc: '作业刚写完一半，手机震动不断——好兄弟在群里疯狂@你，怎么选？',
            choices: [
              { title: '去球场打到天黑，一记中投绝杀！', tag: '热血青春', desc: '挥洒汗水增进兄弟情，场边还有女生鼓掌！', preview: '健康+5 · 魅力+4 · 心态+5', run: (st) => ({ text: '你投进关键绝杀引爆全场欢呼，回家虽然累瘫但快乐得飞起！', deltas: applyStatDelta(st, { health: 5, charm: 4, mood: 5 }) }) },
              { title: '推掉邀约，老实刷完一套数学压轴卷', tag: '卷王本色', desc: '别人玩乐我悄悄变强，下周月考惊艳全班！', preview: '智力+5 · 心态-1', run: (st) => { st.education.studyEffort = clamp(st.education.studyEffort + 5, 0, 100); return { text: '攻克三道几何压轴题，老师周一专门把你的卷子贴在展示栏！', deltas: applyStatDelta(st, { intellect: 5, mood: -1 }) }; } },
              { title: '溜去网吧开黑五连坐（小心班主任巡街！）', tag: '叛逆刺激', desc: '大概率爽玩一晚，但有30%概率被巡街老师逮个正着叫家长！', preview: '心态+8 或 叫家长心态-4', run: (st) => Math.random() < 0.7 ? { text: '五连胜一路超神，没被抓到平安溜回家，爽歪歪！', deltas: applyStatDelta(st, { mood: 8, eq: 2, health: -2 }) } : { text: '坏了！刚推上高地一只手拍在你肩上——班主任站在身后，喜提请家长套餐。', deltas: applyStatDelta(st, { mood: -4, intellect: 1 }) } }
            ]
          },
          {
            isMilestone: false, tone: 'bad', logTag: '意外事故', badge: '⚠️ 初中意外·拉伤退赛',
            title: '校运会接力冲刺意外拉伤脚踝，刚好撞上期中大考！',
            desc: '医务室冰敷完医生建议静养两周，但下周就是关键的分班摸底考……',
            choices: [
              { title: '拄拐在家边养伤边听网课刷错题', tag: '意志顽强', desc: '因祸得福静下心复盘了整学期薄弱知识点！', preview: '智力+5 · 健康+2 · 升学底蕴↑', run: (st) => { st.education.studyEffort = clamp(st.education.studyEffort + 6, 0, 100); return { text: '塞翁失马！静养两周让你彻底吃透了函数和物理力学，复考一鸣惊人！', deltas: applyStatDelta(st, { intellect: 5, health: 2, mood: 4 }) }; } },
              { title: '趁病假痛痛快快躺平休养追番', tag: '彻底放松', desc: '脚伤恢复飞快，心情也无比舒畅。', preview: '健康+5 · 心态+6 · 智力-1', run: (st) => ({ text: '难得清闲两周彻底满血复活，返校后精气神焕然一新。', deltas: applyStatDelta(st, { health: 5, mood: 6, intellect: -1 }) }) },
              { title: '带伤硬撑着一瘸一拐天天到校', tag: '拼命三郎', desc: '感动了班主任，但脚踝肿得更厉害了！', preview: '智力+3 · 健康-5', run: (st) => ({ text: '虽然没落下进度，但脚伤反复拖了一个多月才利索。', deltas: applyStatDelta(st, { intellect: 3, health: -5, mood: -2 }) }) }
            ]
          }
        ]);
      }
      const pKey = isMid ? 'middle' : 'primary';
      const schoolDesc = `${s.education.schoolName} · ${pick(isMid ? ['数理化难度攀升，中考目标愈发清晰。', '球场、社团、学业与零花钱储蓄，少年生活丰富多彩。', '先把压岁钱存入银行吃息，满16岁即可开启基金与股票账户！'] : ['期末三好学生评选临近，校园活动热火朝天。', '课余兴趣班、体育社团与小本生意都充满新鲜感。', '每一季都有不同际遇，均衡成长还是单点冲刺由你决定！'])}`;
      return drawNonRepeatingStageEvent(s, pKey, pKey, `${s.age}岁·${isMid ? '初中' : '小学'}`, schoolDesc, 4);
    }

    // 15-17岁 高中/职高（或高四复读）
    if (s.age < 18 || (s.stage === 'high' && !s.flags.gaokaoDone)) {
      const isVoc = s.education.schoolTier === 'vocational';
      if (Math.random() < 0.26) {
        return pick([
          {
            isMilestone: false, tone: 'bad', logTag: '危机考验', badge: '校园风波·青春抉择',
            title: '班主任把你叫进办公室：听说你在和隔壁班同学早恋？',
            desc: '桌上的成绩单和传阅纸条摆在一起，班主任眼神犀利地盯着你……',
            choices: [
              { title: '坦诚约定：互相督促冲名校，一起变优秀！', tag: '双向奔赴', desc: '把心动转化为学习动力，双双考上理想大学！', preview: '智力+4 · 心态+6 · 情商+3', run: (st) => { st.education.studyEffort = clamp(st.education.studyEffort + 5, 0, 100); return { text: '班主任被你们的清醒打动了！两人周末一起泡图书馆刷题，成绩齐齐猛涨！', deltas: applyStatDelta(st, { intellect: 4, mood: 6, eq: 3 }) }; } },
              { title: '果断封心锁爱，一切以高考为重', tag: '绝对理智', desc: '斩断情丝专攻五三，虽然有点遗憾但效率极高。', preview: '智力+6 · 心态-3', run: (st) => { st.education.studyEffort = clamp(st.education.studyEffort + 8, 0, 100); return { text: '你狠心把所有心思收回到习题册，下次月考冲进年级前列。', deltas: applyStatDelta(st, { intellect: 6, mood: -3 }) }; } },
              { title: '偷偷转入地下，青春不谈恋爱太亏了！', tag: '叛逆浪漫', desc: '每天偷偷牵手压马路，快乐拉满但学习分心。', preview: '魅力+4 · 心态+8 · 智力-2', run: (st) => ({ text: '夕阳下的操场和耳机分你一半的旋律，成了这辈子最闪亮的青春记忆。', deltas: applyStatDelta(st, { charm: 4, mood: 8, intellect: -2 }) }) }
            ]
          },
          {
            isMilestone: false, tone: 'bad', logTag: '突发意外', badge: '校园意外·霸凌风波',
            title: '校门口几个高年级混混拦住你要“借点零花钱”！',
            desc: '对方人多势众堵在巷口，周围路人不多，你怎么应对？',
            choices: [
              { title: '机智周旋拖延，大声呼救并向保安/老师报警！', tag: '沉着机智', desc: '不吃眼前亏，让混混被学校通报处理！', preview: '情商+5 · 心态+4 · 无伤脱身', run: (st) => ({ text: '你冷静退到监控区大声呼叫保安，几个混混当场被带走记大过，全班对你刮目相看！', deltas: applyStatDelta(st, { eq: 5, mood: 4 }) }) },
              { title: '血气方刚硬刚回去！（看健康体格）', tag: '硬汉出击', desc: '体格强壮可一战成名，体弱可能挂彩！', preview: '健康≥70赢面大 · 否则健康-6', run: (st) => st.stats.health >= 70 ? { text: '你常年锻炼身手敏捷，反手制服领头那小子，从此全校没人敢惹你！', deltas: applyStatDelta(st, { charm: 5, mood: 7, health: -1 }) } : { text: '寡不敌众挨了两下，还好老师及时赶到，卧床养了两周伤。', deltas: applyStatDelta(st, { health: -6, mood: -3 }) } },
              { title: '先交出几百块脱身，回家立刻告诉父母报警', tag: '安全第一', desc: '人身安全最重要，钱后续警方追回。', preview: '无伤 · 心态+2', run: (st) => ({ text: '安全第一！当晚父母报警，对方家长赔礼道歉并加倍退还了钱。', deltas: applyStatDelta(st, { mood: 2, eq: 2 }) }) }
            ]
          },
          {
            isMilestone: false, tone: 'good', logTag: '意外奇遇', badge: '✨ 青春奇遇·全网出圈',
            title: '你随手拍的学习/球场高光短视频一夜爆火破百万播放！',
            desc: '后台私信爆满，有品牌方递来推广邀约，班里同学也纷纷找你合影……',
            choices: [
              { title: '趁热接一条正能量文具/运动商单！', tag: '变现第一桶金', desc: '合法合规赚一笔零花钱，还不耽误正经学习！', preview: '现金+¥1.2万 · 魅力+4 · 情商+3', run: (st) => { st.finance.cash += 12000; return { text: '青春第一笔大额商单 ¥1.2万 到账，爸妈直呼这娃有出息！', deltas: applyStatDelta(st, { charm: 4, eq: 3, mood: 6 }) }; } },
              { title: '把流量导成免费学习干货群，倒逼自己冲高分', tag: '学霸网红', desc: '全网监督刷题，高考底蕴猛涨！', preview: '智力+6 · 学习力↑ · 魅力+3', run: (st) => { st.education.studyEffort = clamp(st.education.studyEffort + 8, 0, 100); return { text: '上万同龄人跟你一起打卡早读，你越学越起劲，模考成绩一路飙升！', deltas: applyStatDelta(st, { intellect: 6, charm: 3, mood: 5 }) }; } },
              { title: '低调关掉评论区，专心过好平静高中生活', tag: '宠辱不惊', desc: '不被短暂流量冲昏头脑，保持稳健节奏。', preview: '心态+6 · 智力+3', run: (st) => ({ text: '喧嚣退去后你的心态愈发沉稳，连班主任都夸你有大将之风。', deltas: applyStatDelta(st, { mood: 6, intellect: 3 }) }) }
            ]
          }
        ]);
      }
      return drawNonRepeatingStageEvent(
        s, 'high', isVoc ? 'vocational' : 'high',
        `${s.age}岁·${isVoc ? '职高中专' : (s.flags.repeatedGaokao ? '高四复读' : '高中冲刺')}`,
        isVoc ? '实训车间与社会实践机会多，16岁已可开启草根轻创！' : `${s.education.schoolName} · 每一季的取舍都会写进青春与高考成绩单！`,
        4
      );
    }

    // 大学/硕士/博士在读
    if (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd') {
      if (Math.random() < 0.25) {
        return pick([
          {
            isMilestone: false, tone: 'bad', logTag: '危机考验', badge: '校园警报·兼职骗局',
            title: '校园群刷到“日结500元动动手指刷单兼职”！',
            desc: '对方先发了30元试做红包让你放松警惕，接着要求你垫付 ¥8,000 做大额返佣任务……',
            choices: [
              { title: '拿完30元试做红包直接拉黑并举报反诈！', tag: '反诈大师', desc: '虎扑老哥绝不上当！顺手还给辅导员发了预警。', preview: '解锁「人间清醒」 · 智力+2 · 情商+3', run: (st) => { st.finance.cash += 30; unlockAch(st, 'anti_scam'); return { text: '薅了骗子30块奶茶钱后反手举报封号，院里还发了反诈宣传表扬！', deltas: applyStatDelta(st, { intellect: 2, eq: 3, mood: 6 }) }; } },
              { title: '鬼迷心窍转了¥8,000博返佣', tag: '血泪踩坑', desc: '天上不会掉馅饼，大概率血本无归！', preview: '损失¥8,000 · 心态-9', disabled: s.finance.cash < 8000, disabledTip: '现金不足8千', run: (st) => { st.finance.cash -= 8000; return { text: '转完账对方秒拉黑！去派出所做完笔录吃了一个月泡面，长了大记性。', deltas: applyStatDelta(st, { mood: -9, intellect: 2 }) }; } },
              { title: '写篇防骗拆解帖发校园论坛，火成热帖', tag: '正义学霸', desc: '帮全校同学避雷，收获一大波粉丝与好感！', preview: '魅力+4 · 情商+4 · 心态+5', run: (st) => { unlockAch(st, 'anti_scam'); return { text: '你的反诈攻略阅读量破五万，成了校园名人！', deltas: applyStatDelta(st, { charm: 4, eq: 4, mood: 5 }) }; } }
            ]
          },
          {
            isMilestone: false, tone: 'good', logTag: '意外奇遇', badge: '🎓 校园商机·青春创业',
            title: '学长拉你合伙做校园快递代取/小程序项目！',
            desc: '只需投入 ¥5,000 启动费和课余精力，搞好了在校就能月入过万！',
            choices: [
              { title: '入股 ¥5,000 一起干！', tag: '小试商海', desc: '70%概率盈利大赚2~5倍，30%概率平本散伙！', preview: '投¥5,000 · 高概率大赚¥1.8万~3.5万', disabled: s.finance.cash < 5000, disabledTip: '现金不足5千', run: (st) => { st.finance.cash -= 5000; if (Math.random() < 0.72) { const g = roundInt(rand(18000, 36000)); st.finance.cash += g; return { text: `爆火全校！期末分红直接落袋 ${fmtMoney(g)}，提前攒下人生第一桶金！`, deltas: applyStatDelta(st, { eq: 5, mood: 7 }) }; } st.finance.cash += 3500; return { text: '同行太卷没做大，收尾分回 ¥3,500，但攒了宝贵创业经验。', deltas: applyStatDelta(st, { eq: 3, intellect: 2 }) }; } },
              { title: '不投钱，以技术/宣传入干股分红', tag: '空手套白狼', desc: '凭本事换收益，稳赚不赔！', preview: '零风险 · 现金+¥9,000 · 智力+2', run: (st) => { st.finance.cash += 9000; return { text: '你包办了核心设计与推广，一分钱没掏稳稳分到 ¥9,000！', deltas: applyStatDelta(st, { intellect: 2, eq: 4, mood: 4 }) }; } },
              { title: '婉拒合伙，专心备考深造/刷简历', tag: '专注主线', desc: '不分散精力，把绩点和专业做到极致。', preview: '智力+5 · 心态+2', run: (st) => ({ text: '心无旁骛泡图书馆，专业排名又前进了几名。', deltas: applyStatDelta(st, { intellect: 5, mood: 2 }) }) }
            ]
          }
        ]);
      }
      const stageName = s.stage === 'phd' ? '博士攻关' : (s.stage === 'grad' ? '硕士科研' : '大学时光');
      return drawNonRepeatingStageEvent(
        s, 'university', s.stage === 'university' ? 'university' : 'grad',
        `${s.age}岁·${stageName}`,
        `${s.education.schoolName} · ${s.stage === 'university' ? '卷绩点、名企实习、校园恋爱、穷游看世界或创业搞钱，每季不重样！' : '实验室攻坚、顶刊投稿、名企实习与创业孵化都在等你！'}`,
        4
      );
    }

    // 退休与养老（60-100岁）
    if (s.career.isRetired) {
      if (Math.random() < 0.26) {
        return pick([
          {
            isMilestone: false, tone: 'bad', logTag: '危机考验', badge: '银发江湖·防骗考验',
            title: '小区门口免费领鸡蛋：推销员力荐“量子神床”！',
            desc: '热情的小伙一口一个“叔/姨”叫得比亲人还甜，劝你花 ¥8万 买一套“包治百病康养仪”……',
            choices: [
              { title: '白嫖完免费鸡蛋转身就走，顺手举报！', tag: '人间清醒', desc: '“小伙子，我在虎扑混了五十年，这套路我比你熟！”', preview: '解锁「人间清醒」 · 智力+3 · 心态+6', run: (st) => { unlockAch(st, 'anti_scam'); return { text: '稳稳拎着一袋免费土鸡蛋潇洒离去，顺手提醒了邻居大爷别上当！', deltas: applyStatDelta(st, { intellect: 3, mood: 6, eq: 3 }) }; } },
              { title: '给孩子打个电话核实后再做决定', tag: '听劝稳妥', desc: '大事多跟家里商量，亲子关系更融洽。', preview: '亲子关系+6 · 心态+4', run: (st) => { for (const c of st.children) c.bond = clamp(c.bond + 6, 0, 100); unlockAch(st, 'anti_scam'); return { text: '孩子三言两语拆穿骗局，周末专门开车来陪你吃大餐。', deltas: applyStatDelta(st, { mood: 4, eq: 2 }) }; } },
              { title: '耳根一软刷卡买下（¥8万）', tag: '交智商税', desc: '图个心理安慰？结果大概率货不对板！', preview: '花费¥8万 · 心态-8', disabled: s.finance.cash < 80000, disabledTip: '现金不足8万', run: (st) => { st.finance.cash -= 80000; return { text: '搬回家发现就是普通发热垫，气得血压飙升！', deltas: applyStatDelta(st, { mood: -8, health: -3 }) }; } }
            ]
          },
          {
            isMilestone: false, tone: 'bad', logTag: '意外事故', badge: '🏥 银发健康·突发警报',
            title: '深夜突感胸闷气短：急救后医生给出两套治疗方案',
            desc: '岁月不饶人，好在送医及时！医生询问你是走进口特效自费方案还是常规医保方案。',
            choices: [
              { title: '不差钱！全套三甲专家+进口特效药调理', tag: '保命第一', desc: '钱就是用来换命和生活质量的！彻底稳住身体。', preview: '花¥4.5万 · 健康+12 · 心态+5', disabled: s.finance.cash < 45000, disabledTip: '现金不足4.5万', run: (st) => { st.finance.cash -= 45000; return { text: '专家团队精准施治，出院后你步伐矫健精神焕发！', deltas: applyStatDelta(st, { health: 12, mood: 5 }) }; } },
              { title: '走常规医保住院保守治疗', tag: '稳妥经济', desc: '医保报销大部分，慢慢静养恢复。', preview: '花¥8,000 · 健康+4 · 心态+1', run: (st) => { st.finance.cash -= 8000; return { text: '住院调养两周顺利出院，医保省了不少钱。', deltas: applyStatDelta(st, { health: 4, mood: 1 }) }; } },
              { title: '心疼钱签字提前出院在家硬扛', tag: '风险极大', desc: '强撑着不治可能埋下大隐患！', preview: '省钱 · 健康-10', run: (st) => ({ text: '回家后气色一直不太好，孩子们急得直劝你赶紧复查。', deltas: applyStatDelta(st, { health: -10, mood: -4 }) }) }
            ]
          },
          {
            isMilestone: false, tone: 'good', logTag: '意外奇遇', badge: '✨ 银发奇遇·越老越红',
            title: '年轻时收藏的老物件/回忆录意外走红，媒体登门采访！',
            desc: '你的前半生故事让全网年轻人直呼过瘾，出版社和纪录片团队纷纷递来合作橄榄枝！',
            choices: [
              { title: '签下版权出版《我的人间百年》回忆录', tag: '流芳留念', desc: '稿费可观，儿孙拿在手里骄傲得不得了！', preview: '现金+¥5.5万 · 心态+9 · 魅力+4', run: (st) => { st.finance.cash += 55000; return { text: '新书登顶畅销榜！进账 ¥5.5万 稿费，全家聚餐为你举杯庆贺！', deltas: applyStatDelta(st, { mood: 9, charm: 4, intellect: 2 }) }; } },
              { title: '顺势开了个银发生活号，和年轻人唠人生经验', tag: '网红长辈', desc: '每天看弹幕笑得合不拢嘴，身心年轻十岁！', preview: '现金+¥2.5万 · 健康+5 · 心态+8', run: (st) => { st.finance.cash += 25000; return { text: '粉丝亲切喊你“宝藏老前辈”，精神头比六十岁还足！', deltas: applyStatDelta(st, { health: 5, mood: 8, eq: 3 }) }; } },
              { title: '把老物件传给子孙当传家宝，低调享清福', tag: '家族传承', desc: '凝聚家族情感，儿孙愈发孝顺贴心。', preview: '亲子亲密+10 · 心态+7 · 健康+4', run: (st) => { for (const c of st.children) c.bond = clamp(c.bond + 10, 0, 100); return { text: '一顿热热闹闹的家宴，把半生沉淀的故事与家风传给下一代。', deltas: applyStatDelta(st, { mood: 7, health: 4 }) }; } }
            ]
          }
        ]);
      }
      return drawNonRepeatingStageEvent(
        s, 'retired', 'retired',
        `${s.age}岁·银发养老`,
        `每季养老金 ${fmtMoney(s.career.quarterlyPension)} 稳稳到账 · ${pick(['晨风微凉，太极与茶香陪伴舒心每一季。', '候鸟旅居、含饴弄孙还是发挥余热做顾问？', '阅尽千帆仍是少年，本季打算怎么享清福？'])}`,
        4
      );
    }

    // 成年职场/科研/创业黄金期（34% 概率触发买房/买车/伴侣/创业/职场/健康好坏大事件！）
    if (Math.random() < 0.34) return buildRandomAdultEvent(s);

    const midlifeNote = (s.age >= 35 && s.age <= 42 && s.career.trackId === 'tech')
      ? '【35岁窗口期】大厂节奏加快，注意兼顾晋升、副业投资与体检养生！'
      : `职务：${s.career.title}（季薪 ${fmtMoney(s.career.quarterlySalary)}）· ${ECONOMY_CYCLES[s.economy].icon} ${ECONOMY_CYCLES[s.economy].label}`;

    return drawNonRepeatingStageEvent(s, 'work', 'work', `${s.age}岁·${getLifeStageLabel(s)}`, midlifeNote, 4);
  }

  function doWorkSprint(st, trackId) {
    const tr = CAREER_TRACKS[trackId] || CAREER_TRACKS.industry;
    st.career.performance = clamp(st.career.performance + randInt(10, 18), 0, 100);
    const partnerHelp = (st.romance.partner && st.romance.partner.support >= 75) ? 0.1 : 0;
    const tongueHelp = hasTalent(st, 'golden_tongue') ? 0.08 : 0;
    const canPromote = st.career.level < tr.levels.length - 1 &&
      (st.career.performance >= 74 + st.career.level * 5 || Math.random() < (0.18 + (st.stats.intellect + st.stats.eq) / 500 + partnerHelp + tongueHelp));

    if (canPromote) {
      st.career.level += 1; st.career.title = tr.levels[st.career.level].title;
      const majorObj = MAJORS.find(m => m.id === st.education.majorId);
      const majorMult = (majorObj && majorObj.trackAffinity.includes(trackId)) ? majorObj.salaryBonus : 1.0;
      const eduMult = 0.85 + st.education.degreeRank * 0.05;
      st.career.quarterlySalary = Math.max(roundInt(st.career.quarterlySalary * 1.25), roundInt(tr.levels[st.career.level].qSalary * st.city.salaryMult * majorMult * eduMult));
      st.career.performance = 55;
      const bonus = roundInt(st.career.quarterlySalary * 0.35);
      st.finance.cash += bonus;
      showToast(`🎉 晋升成功：${st.career.title}！`, 'success');
      return { tag: '职场晋升', text: `大喜过望！凭亮眼战绩晋升「${st.career.title}」，季薪升至 ${fmtMoney(st.career.quarterlySalary)}，另发奖金 ${fmtMoney(bonus)}！`, deltas: applyStatDelta(st, { mood: 8, eq: 3, intellect: 2, health: -2 }) };
    }

    const spotBonus = Math.random() < 0.32 ? roundInt(st.career.quarterlySalary * 0.22) : 0;
    if (spotBonus) st.finance.cash += spotBonus;
    const healthHit = trackId === 'tech' ? -4 : (trackId === 'gov' ? -1 : -2);
    return {
      text: spotBonus ? `核心项目完美交付！全员邮件点名表扬，发放季度激励 ${fmtMoney(spotBonus)}！` : (trackId === 'research' ? '实验取得阶段突破，论文投出外审，离评职称又近一步。' : '一季兢兢业业啃下硬骨头，绩效稳步积累。'),
      deltas: applyStatDelta(st, { intellect: trackId === 'research' ? 4 : 2, eq: 2, health: healthHit, mood: spotBonus ? 3 : -2 })
    };
  }

  function buildRandomAdultEvent(s) {
    const pool = [];
    // 1. 买房大机遇：开发商8折特价笋盘（可直接当场抢购上车！）
    const studioTpl = HOUSE_CATALOG[0];
    const discPrice = roundInt(getHousePrice(s, studioTpl) * 0.8);
    const discDown = roundInt(discPrice * 0.3);
    if (s.finance.cash >= discDown) {
      pool.push({
        isMilestone: false, tone: 'good', logTag: '房产大事', badge: '🏠 置业良机·限量笋盘',
        title: `房东急出国套现：8折特价甩卖「${studioTpl.name}」！`,
        desc: `市场价 ${fmtMoney(getHousePrice(s, studioTpl))} 的精装房，房东急需用钱只要 ${fmtMoney(discPrice)}（3成首付仅 ${fmtMoney(discDown)}），抢不抢？`,
        choices: [
          {
            title: `果断 3 成首付抢下！（首付 ${fmtMoneyShort(discDown)}）`, tag: '抄底置业', desc: '低于市价20%拿下房产，账面净资产当场大涨！',
            preview: `首付${fmtMoneyShort(discDown)} · 喜提房产 · 净赚价差`,
            run: (st) => {
              st.finance.cash -= discDown;
              const loanAmt = discPrice - discDown, qRate = 0.042 / 4, quarters = 80;
              const qPay = roundInt(loanAmt * (qRate * Math.pow(1 + qRate, quarters)) / (Math.pow(1 + qRate, quarters) - 1));
              const hid = uid(), lid = uid();
              st.finance.loans.push({ id: lid, name: `${studioTpl.name}特价房贷`, type: 'mortgage', principal: loanAmt, remaining: loanAmt, annualRate: 0.042, quarterlyPayment: qPay, quartersLeft: quarters, totalQuarters: quarters, collateralHouseId: hid });
              st.assets.houses.push({ id: hid, templateId: studioTpl.id, name: studioTpl.name, purchasePrice: discPrice, currentValue: getHousePrice(st, studioTpl), rentRate: studioTpl.rentRate, schoolBonus: studioTpl.schoolBonus, moodBonus: studioTpl.moodBonus, charmBonus: studioTpl.charmBonus, isRented: st.assets.houses.some(h => !h.isRented), mortgageLoanId: lid });
              return { text: `手速拉满！你以8折白菜价拿下「${studioTpl.name}」，过完户中介当场报价就高出一大截！`, deltas: applyStatDelta(st, { mood: 9, eq: 2 }) };
            }
          },
          { title: '手头资金另有大用，忍痛放弃', tag: '现金为王', desc: '保持高流动性，留着子弹等股票或创业风口。', preview: '心态+2 · 保留现金', run: (st) => ({ text: '你冷静评估了现金流，选择继续观望。', deltas: applyStatDelta(st, { mood: 2, intellect: 1 }) }) },
          { title: '牵线介绍给买房朋友，顺手赚笔茶水费', tag: '人脉变现', desc: '自己不买也能做个顺水人情，还收了中介感谢费！', preview: '现金+¥1.8万 · 情商+4', run: (st) => { st.finance.cash += 18000; return { text: '朋友火速签单喜提笋盘，请吃大餐外加塞了 ¥1.8万 感谢红包！', deltas: applyStatDelta(st, { eq: 4, mood: 4 }) }; } }
        ]
      });
    }

    // 2. 买车/开车大事：4S店清库抄底 或 路上追尾纠纷
    if (s.assets.cars.length > 0) {
      pool.push({
        isMilestone: false, tone: 'bad', logTag: '车产大事', badge: '🚗 突发事故·道路剐蹭',
        title: '高架桥变道遇豪车剐蹭：对方开口索赔 ¥3.5万！',
        desc: '早高峰车流拥堵，一辆豪车强行加塞擦到你的前杠，对方下车气势汹汹要求私了。',
        choices: [
          { title: '坚决不私了！调行车记录仪报警走交警定责', tag: '硬核维权', desc: '有理走遍天下，大概率判对方全责反赔你误工费！', preview: '75%反赔¥8,000 / 25%各负其责', run: (st) => Math.random() < 0.75 ? { text: (st.finance.cash += 8000, '行车记录仪铁证如山！交警判对方全责，修车全免外加获赔 ¥8,000 误工折旧费！'), deltas: applyStatDelta(st, { mood: 6, eq: 3 }) } : { text: (st.finance.cash -= 6000, '交警判双方同等责任，走完保险自费花了 ¥6,000 买个教训。'), deltas: applyStatDelta(st, { mood: -3 }) } },
          { title: '赶着开重要会议，砍价¥1万私了快走', tag: '花钱消灾', desc: '时间更值钱，息事宁人抓紧赶路。', preview: '花¥1万 · 保住重要会议', disabled: s.finance.cash < 10000, disabledTip: '现金不足1万', run: (st) => { st.finance.cash -= 10000; return { text: '忍痛转了 ¥1万 赶紧赶往公司，好在没误了大客户签约。', deltas: applyStatDelta(st, { mood: -4, eq: 1 }) }; } },
          { title: '拍视频冷静普法，对方心虚赔礼撤退', tag: '社牛压场', desc: '情商高的人连吵架都能占尽上风！', preview: '情商+4 · 无损解决', run: (st) => ({ text: '你条理清晰拿出法律条款和清晰视频，对方自知理亏灰溜溜道歉赔钱修车！', deltas: applyStatDelta(st, { eq: 4, mood: 5 }) }) }
        ]
      });
    } else if (s.finance.cash >= 88000) {
      const carTpl = CAR_CATALOG[1];
      const salePrice = 88000;
      pool.push({
        isMilestone: false, tone: 'good', logTag: '喜提爱车', badge: '🚗 购车良机·4S店清库',
        title: `年底4S店冲量：原价11.8万「${carTpl.name}」75折清库！`,
        desc: `销售朋友偷偷给你留了最后一台现车，全款只要 ¥8.8万 包牌照，省下整整3万元，冲不冲？`,
        choices: [
          {
            title: '果断刷卡 ¥8.8万 喜提人生第一辆四轮车！', tag: '省下3万', desc: '直接拥有家用代步车，出行幸福感与魅力双升！',
            preview: '花¥8.8万 · 喜提爱车 · 魅力+3 · 心态+6',
            run: (st) => {
              st.finance.cash -= salePrice;
              st.assets.cars.push({ id: uid(), templateId: carTpl.id, name: carTpl.name, purchasePrice: salePrice, currentValue: roundInt(carTpl.price * 0.92), quarterlyUpkeep: carTpl.upkeep, charmBonus: carTpl.charm, eqBonus: carTpl.eq, moodBonus: carTpl.mood });
              return { text: `钥匙到手！你以超低清库价 ¥8.8万 拿下「${carTpl.name}」，周末立马带家人郊游！`, deltas: applyStatDelta(st, { charm: carTpl.charm, eq: carTpl.eq, mood: carTpl.mood + 3 }) };
            }
          },
          { title: '暂时地铁通勤够用，把钱留给买房或理财', tag: '延迟满足', desc: '车是消耗品，等资产厚实点再一步到位上豪车！', preview: '心态+2 · 省下养车费', run: (st) => ({ text: '你克制住了提车冲动，决定先让钱在理财账户里生钱。', deltas: applyStatDelta(st, { mood: 2, intellect: 1 }) }) },
          { title: '把名额转给急需买车的同事，换顿大餐+人情', tag: '广结善缘', desc: '同事省了3万对你感激不尽！', preview: '情商+4 · 现金+¥3,000', run: (st) => { st.finance.cash += 3000; return { text: '同事喜提新车硬塞给你 ¥3,000 感谢费外加请吃豪华海鲜！', deltas: applyStatDelta(st, { eq: 4, mood: 4 }) }; } }
        ]
      });
    }

    // 3. 配偶/家庭大事（已婚/恋爱专属）
    if (s.romance.partner) {
      const p = s.romance.partner;
      pool.push({
        isMilestone: false, tone: 'good', logTag: '伴侣大事', badge: '❤️ 伴侣风云·家庭抉择',
        title: `${p.name}面临外地高薪调动机会，家庭如何取舍？`,
        desc: `${p.name}的公司开出涨薪35%的管理岗，但未来一年会经常出差，顾家时间减少。`,
        choices: [
          { title: '全力支持伴侣冲刺事业，我多扛家庭事务！', tag: '神仙伴侣', desc: '伴侣年薪暴涨35%、感情与支持度大增，你稍微辛苦些。', preview: '伴侣收入+35% · 感情+10 · 健康-2', run: (st) => { st.romance.partner.quarterlyIncome = roundInt(st.romance.partner.quarterlyIncome * 1.35); st.romance.partner.affection = clamp(st.romance.partner.affection + 10, 0, 100); st.romance.partner.support = clamp(st.romance.partner.support + 6, 0, 100); return { text: `${p.name}感动得紧紧抱住你，履新后事业腾飞，家庭现金流暴涨！`, deltas: applyStatDelta(st, { mood: 6, health: -2 }) }; } },
          { title: '温情沟通：钱够花就行，更看重朝夕陪伴', tag: '细水长流', desc: '伴侣婉拒了异地调动，把周末留给彼此和家人。', preview: '心态+7 · 健康+3 · 感情+4', run: (st) => { st.romance.partner.affection = clamp(st.romance.partner.affection + 4, 0, 100); return { text: '你们推心置腹聊了一晚，决定把陪伴放在第一位，小日子越过越甜。', deltas: applyStatDelta(st, { mood: 7, health: 3 }) }; } },
          { title: '一起规划借机跳槽/创业，夫妻双双升级！', tag: '双向奔赴', desc: '把伴侣新圈层资源转化为双方共同的事业跳板！', preview: '伴侣收入+20% · 情商+4 · 现金+¥2万', run: (st) => { st.romance.partner.quarterlyIncome = roundInt(st.romance.partner.quarterlyIncome * 1.2); st.finance.cash += 20000; return { text: '你们互相引荐人脉双赢起飞，成了朋友圈最羡慕的强强联合！', deltas: applyStatDelta(st, { eq: 4, mood: 6 }) }; } }
        ]
      });
    }

    // 4. 创业公司重大危机/并购机遇（有创业公司专属！）
    if (s.finance.ventures.length > 0) {
      const v = s.finance.ventures[0];
      pool.push({
        isMilestone: false, tone: 'bad', logTag: '创业大事', badge: '🚀 商海危机·合伙人背刺',
        title: `突发风暴：「${v.name}」二号高管暗中拉客户自立门户！`,
        desc: '财务紧急来报：核心高管私下拷贝客户名单准备带团队另起炉灶，公司估值危在旦夕！',
        choices: [
          { title: '雷霆起诉+竞业索赔，铁腕清理门户！', tag: '绝不姑息', desc: '花 ¥4万 律师费强硬反击，大概率追回赔偿并稳住军心！', preview: '花¥4万 · 70%追回¥15万且估值+15%', disabled: s.finance.cash < 40000, disabledTip: '需4万律师费', run: (st) => { st.finance.cash -= 40000; if (Math.random() < 0.72) { st.finance.cash += 150000; v.valuation = Math.min(v.growthCap, roundInt(v.valuation * 1.15)); return { text: '法务雷霆出击一举胜诉！不仅获赔 ¥15万，全公司士气大振估值不降反升！', deltas: applyStatDelta(st, { eq: 4, mood: 7 }) }; } v.valuation = roundInt(v.valuation * 0.85); return { text: '官司拉扯耗费精力，好在保住了核心老客户，公司元气略损。', deltas: applyStatDelta(st, { mood: -5, health: -3 }) }; } },
          { title: '亲自逐一拜访大客户+提拔年轻骨干', tag: '亲自救火', desc: '用人格魅力和让利稳住基本盘，累但零额外成本。', preview: '保住估值 · 情商+5 · 健康-4', run: (st) => ({ text: '你连飞六座城市请大客户喝酒表诚意，成功稳住90%订单，团队更加团结！', deltas: applyStatDelta(st, { eq: 5, health: -4, mood: 2 }) }) },
          { title: '借机引入战略投资方高价出售部分股权', tag: '化危为机', desc: '顺势把公司卖给行业巨头高位套现离场！', preview: '高位套现并购退出 · 心态+5', run: (st) => { const idx = st.finance.ventures.findIndex(x => x.id === v.id); const cashOut = roundInt(v.valuation * (v.equity / 100) * 1.15); st.finance.cash += cashOut; if (idx >= 0) st.finance.ventures.splice(idx, 1); return { text: `神级资本运作！你反手把「${v.name}」溢价卖给巨头，净落袋 ${fmtMoney(cashOut)}！`, deltas: applyStatDelta(st, { mood: 8, eq: 5 }) }; } }
        ]
      });
    }

    // 5. 寒冬裁员事件
    if (s.career.hasJob && s.career.trackId !== 'gov' && s.career.trackId !== 'freelance' && s.age >= 30 && s.economy === 'recession') {
      pool.push({
        isMilestone: false, tone: 'bad', logTag: '危机考验', badge: '💼 突发事件·职场风云',
        title: '寒冬降本增效：部门传出优化裁员风声！',
        desc: 'HR约谈了几位老同事，会议室气氛凝重，你打算怎么破局？',
        choices: [
          { title: '拿N+1大礼包体面走人，顺势转型', tag: '落袋为安', desc: '拿到一笔可观赔偿金，转身创业或投资！', preview: '获N+1赔偿 · 转为自由轨 · 健康+4', run: (st) => { const comp = roundInt(st.career.quarterlySalary * clamp(st.career.yearsWorked * 0.35, 0.8, 3.2)); st.finance.cash += comp; enterCareer(st, 'freelance', 0); return { text: `爽快签字拿下 ${fmtMoney(comp)} 大礼包！塞翁失马，正好筹谋下一程。`, deltas: applyStatDelta(st, { mood: 3, health: 4 }) }; } },
          { title: '主动扛活秀肌肉，硬刚熬过寒冬', tag: '逆流而上', desc: '留下来就是核心班底，但压力拉满。', preview: '保岗 · 绩效+15 · 健康-5 · 心态-4', run: (st) => { st.career.performance = clamp(st.career.performance + 15, 0, 100); return { text: '连熬数周交出硬核降本方案，成功留任赢得大老板信任！', deltas: applyStatDelta(st, { health: -5, mood: -4, eq: 3 }) }; } },
          { title: '趁机社招转入更稳的国企/体制', tag: '弃卷求稳', desc: '告别裁员焦虑，换个旱涝保收的平台。', preview: '转入体制/国企线 · 极稳', run: (st) => { enterCareer(st, 'gov', Math.min(2, st.career.level)); return { text: '虽薪资略降，但成功社招上岸大型国企，从此告别裁员噩梦！', deltas: applyStatDelta(st, { mood: 6, health: 4 }) }; } }
        ]
      });
    }

    // 6. 老板画饼期权 vs 现金加薪
    if (s.career.hasJob && !s.career.isRetired) {
      pool.push({
        isMilestone: false, logTag: '职场大事', badge: '💼 职场博弈·谈薪时刻',
        title: '老板找你画饼：降薪换“未来上市原始股期权”？',
        desc: '老板泡了一壶茶语重心长：“年轻人别只看眼前工资，咱一起干大事，三年后财务自由！”',
        choices: [
          { title: '婉拒画饼，坚决要求真金白银涨薪！', tag: '现金为王', desc: '“老板我房贷车贷等着还呢，现金最实在！”', preview: '季薪+7% · 情商+3', run: (st) => { st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.07); unlockAch(st, 'anti_scam'); return { text: '老板见你不好忽悠，干脆痛快给你涨了7%底薪！', deltas: applyStatDelta(st, { eq: 3, mood: 4 }) }; } },
          { title: '赌一把！接受期权协议搏上市翻身', tag: '豪赌风口', desc: '35%概率兑现大笔期权暴击，65%概率变废纸一张！', preview: '35%暴赚¥28万 / 65%变空气', run: (st) => Math.random() < 0.35 ? { text: (st.finance.cash += 280000, '卧槽真上市了！期权行权净套现 ¥28万，全公司羡慕嫉妒恨！'), deltas: applyStatDelta(st, { mood: 10 }) } : { text: '两年后公司融资失败，期权纸直接变成纪念品……', deltas: applyStatDelta(st, { mood: -5, intellect: 2 }) } },
          { title: '笑眯眯打太极，底薪不变外加项目提成', tag: '高情商博弈', desc: '既给足老板面子，又守住自己底线！', preview: '情商+4 · 现金+¥1.2万', run: (st) => { st.finance.cash += 12000; return { text: '一通高情商拉扯拿下项目提成 ¥1.2万，老板还夸你懂事！', deltas: applyStatDelta(st, { eq: 4, mood: 4 }) }; } }
        ]
      });
    }

    // 7. 熟人拉入股 + A股波段 + 体检危机
    pool.push({
      isMilestone: false, tone: 'bad', logTag: '危机考验', badge: '人间烟火·人情考验',
      title: '发小找上门：拉你入股一个“稳赚不赔”的项目',
      desc: '老同学拍胸脯说发现暴利商机，想拉你投 ¥5万 一起发财。步行街老哥都懂这题……',
      choices: [
        { title: '投¥5万小试牛刀，赌一把风口', tag: '高风险博弈', desc: '42%概率翻倍暴赚，58%概率朋友都没得做！', preview: '花¥5万 · 概率赚¥13.5万或打水漂', disabled: s.finance.cash < 50000, disabledTip: '现金需≥5万', run: (st) => { st.finance.cash -= 50000; if (Math.random() < 0.42 + (st.stats.intellect > 75 ? 0.1 : 0)) { st.finance.cash += 135000; return { text: '真成了！项目切中风口，发小按约打来 ¥13.5万分红！', deltas: applyStatDelta(st, { mood: 8, eq: 3 }) }; } return { text: '不出所料翻车！项目半年黄了发小失联，¥5万买了次教训。', deltas: applyStatDelta(st, { mood: -7, intellect: 2 }) }; } },
        { title: '客气婉拒，抢着买单维持体面', tag: '人间清醒', desc: '“钱全存定期/还房贷了！”既保钱包又保友情。', preview: '花¥800 · 情商+4 · 稳健无伤', run: (st) => { st.finance.cash -= 800; unlockAch(st, 'anti_scam'); return { text: '话术滴水不漏婉拒入股，抢着买了顿饭体面散场。', deltas: applyStatDelta(st, { eq: 4, mood: 2 }) }; } },
        { title: '免费做商业尽调，帮他拆穿加盟坑', tag: '仗义军师', desc: '凭专业头脑点破套路，救老同学一命！', preview: '智力+2 · 情商+5 · 心态+4', run: (st) => { unlockAch(st, 'anti_scam'); return { text: '三言两语点破快招加盟割韭菜套路，发小惊出冷汗对你感激涕零！', deltas: applyStatDelta(st, { intellect: 2, eq: 5, mood: 4 }) }; } }
      ]
    });

    pool.push({
      isMilestone: false, logTag: '意外奇遇', badge: '📈 财经快讯·牛熊情绪',
      title: '全网热议新赛道暴涨，楼下大爷都在聊A股！',
      desc: '手机推送不断，同事午休全在晒收益截图，连平时不理财的人都准备借钱冲了。',
      choices: [
        { title: '冷静复盘，顺手做一笔精准波段', tag: '理性套利', desc: '高抛低吸搏一波短线红利。', preview: '智力+2 · 概率赚¥1.2万~4.8万', run: (st) => { const win = Math.random() < (0.55 + st.stats.intellect / 300 + (hasTalent(st, 'stock_sense') ? 0.12 : 0)); const delta = win ? roundInt(rand(12000, 48000)) : -roundInt(rand(6000, 18000)); st.finance.cash += delta; st.finance.realizedInvestProfit += delta; return { text: win ? `别人贪婪你克制，精准波段落袋 ${fmtMoney(delta)}！` : `追高慢了半拍吃了大面，亏掉 ${fmtMoney(Math.abs(delta))} 赶紧收手。`, deltas: applyStatDelta(st, { intellect: 2, mood: win ? 5 : -4 }) }; } },
        { title: '稳如泰山，坚持主业与长线定投', tag: '守住认知', desc: '喧嚣终会退潮，不赚认知之外的钱。', preview: '心态+4 · 智力+2 · 健康+2', run: (st) => ({ text: '一个月后妖风退去一片哀嚎，你喝茶庆幸自己稳如磐石。', deltas: applyStatDelta(st, { mood: 4, intellect: 2, health: 2 }) }) },
        { title: '借热点发理性科普文章/短视频', tag: '卖水生意', desc: '淘金热里卖铲子最稳！吸粉赚广告分成。', preview: '魅力+3 · 情商+3 · 现金+¥1.5万+', run: (st) => { const earn = roundInt(rand(10000, 26000)); st.finance.cash += earn; return { text: `理性分析视频播放破十万，平台分成和商单赚了 ${fmtMoney(earn)}！`, deltas: applyStatDelta(st, { charm: 3, eq: 3, mood: 4 }) }; } }
      ]
    });

    pool.push({
      isMilestone: false, tone: 'bad', logTag: '意外事故', badge: '🏥 生活警钟·体检异常',
      title: '体检报告出来：几项指标亮起红色箭头！',
      desc: '长期久坐、熬夜和外卖让身体发出了严厉抗议，早调理还是硬扛？',
      choices: [
        { title: '立刻复查调理 + 自律锻炼', tag: '防微杜渐', desc: '花点小钱换长久安康。', preview: '花¥3,500 · 健康+9 · 心态+4', run: (st) => { st.finance.cash -= 3500; return { text: '医生夸你干预及时，三个月后各项指标全部恢复正常！', deltas: applyStatDelta(st, { health: 9, mood: 4 }) }; } },
        { title: '戒奶茶早睡半小时，在家轻运动', tag: '免费养生', desc: '慢慢调整作息习惯。', preview: '健康+4 · 心态+2', run: (st) => ({ text: '戒掉深夜烧烤后早晨神清气爽。', deltas: applyStatDelta(st, { health: 4, mood: 2 }) }) },
        { title: '趁年轻扛得住，继续猛冲业绩赚钱！', tag: '硬核卷王', desc: '把报告塞进抽屉继续冲KPI。', preview: '现金+¥1.8万 · 健康-6', run: (st) => { st.finance.cash += 18000; return { text: '多拿了 ¥1.8万 奖金，但夜里偶尔感觉心口发紧。', deltas: applyStatDelta(st, { health: -6, mood: -2 }) }; } }
      ]
    });

    pool.push(
      {
        isMilestone: false, logTag: '人情世故', badge: '🥂 同学聚会·十年变迁',
        title: '十年老同学聚会：昔日学渣开着保时捷来发名片！',
        desc: '包厢里觥筹交错，有人炫耀房车，有人悄悄打听你混得怎么样，你打算怎么度过这晚？',
        choices: [
          { title: '不卑不亢聊行业洞察，顺手结交两位实干派同学', tag: '格局拉满', desc: '过滤掉吹牛党，精准链接真正靠谱的合作资源！', preview: '情商+4 · 魅力+3 · 现金+¥1.5万', run: (st) => { st.finance.cash += 15000; adjustRelation(st, 'friends', 5, '同学会结识靠谱实干派'); return { text: '你的沉稳见解赢得真正做实业的老同学赏识，顺手促成一笔 ¥1.5万 咨询合作！', deltas: applyStatDelta(st, { eq: 4, charm: 3, mood: 4 }) }; } },
          { title: '只找当年铁哥们/闺蜜角落干杯叙旧', tag: '纯粹友情', desc: '远离攀比名利场，回忆青春笑到飙泪！', preview: '心态+8 · 死党+6', run: (st) => { adjustRelation(st, 'bestie', 6, '聚会角落痛快叙旧'); return { text: '和死党聊起当年翻墙买烤肠的糗事笑出眼泪，心情无比松弛！', deltas: applyStatDelta(st, { mood: 8, eq: 2 }) }; } },
          { title: '低调买单退场，回家早睡陪家人', tag: '人间清醒', desc: '不参与无意义内耗，留足精力给真正重要的人。', preview: '花¥1,500 · 精力+5 · 心态+4', run: (st) => { st.finance.cash -= 1500; return { text: '礼貌敬完一圈酒体面离场，十点半准时躺平感觉赢麻了！', deltas: applyStatDelta(st, { energy: 5, mood: 4, health: 2 }) }; } }
        ]
      },
      {
        isMilestone: false, tone: 'bad', logTag: '人情考验', badge: '💸 亲戚借钱·两难抉择',
        title: '老家远房亲戚登门：开口借 ¥6万 周转生意！',
        desc: '对方提着两袋土特产满脸赔笑，说周转三个月就还，还拉着父母帮忙说情……',
        choices: [
          { title: '签正规借条借出 ¥6万 帮一把', tag: '仗义相助', desc: '55%概率按期连本带利还清并赢口碑，45%概率拖欠扯皮！', preview: '花¥6万 · 55%收回¥6.8万 / 45%拖欠', disabled: s.finance.cash < 60000, disabledTip: '现金需≥6万', run: (st) => { st.finance.cash -= 60000; if (Math.random() < 0.55) { st.finance.cash += 68000; return { text: '亲戚讲信用！半年后提前还清本金并硬塞了 ¥8,000 利息答谢！', deltas: applyStatDelta(st, { eq: 4, mood: 6 }) }; } return { text: '果然开始装死拖延！好不容易追回一半，剩下打了水漂，买了个深刻教训。', deltas: applyStatDelta(st, { mood: -7, intellect: 2 }) }; } },
          { title: '婉拒大额借款，包个 ¥3,000 慰问红包救急', tag: '守住底线', desc: '救急不救穷，既不伤和气又不把大钱搭进去！', preview: '花¥3,000 · 情商+5 · 父母+3', run: (st) => { st.finance.cash -= 3000; if (st.parents) st.parents.relation = clamp(st.parents.relation + 3, 0, 100); return { text: '你诚恳说明资金全在定期/房贷里，顺手递上 ¥3,000 红包，亲戚挑不出半点毛病！', deltas: applyStatDelta(st, { eq: 5, mood: 3 }) }; } },
          { title: '直接冷脸回绝：“亲兄弟明算账，不外借！”', tag: '果断拒绝', desc: '一分不花彻底断了借钱念想，但亲戚背后可能嘀咕几句。', preview: '守住现金 · 父母关系-2 · 心态+2', run: (st) => { if (st.parents) st.parents.relation = clamp(st.parents.relation - 2, 0, 100); return { text: '虽然场面有点尴尬，但从此再也没人敢随便找你当冤大头！', deltas: applyStatDelta(st, { mood: 2, eq: 1 }) }; } }
        ]
      },
      {
        isMilestone: false, logTag: '数字风口', badge: '📱 意外爆火·流量来袭',
        title: '你随手发的行业吐槽/生活经验贴一夜破 50 万浏览！',
        desc: '后台私信瞬间 99+，好几家品牌方和 MCN 机构发来合作邀约，怎么接住这波泼天流量？',
        choices: [
          { title: '趁热精选靠谱品牌接一波商单变现！', tag: '流量变现', desc: '认真测评不割韭菜，顺手赚笔丰厚外快！', preview: '现金+¥2.2万~4.5万 · 魅力+4', run: (st) => { const g = roundInt(rand(22000, 45000)); st.finance.cash += g; return { text: `两篇高质量合作笔记口碑爆棚，净落袋 ${fmtMoney(g)}！`, deltas: applyStatDelta(st, { charm: 4, eq: 2, mood: 6 }) }; } },
          { title: '顺势整理成系统干货专栏做长期个人IP', tag: '沉淀资产', desc: '不只吃一波快钱，把专业影响力做成护城河！', preview: '智力+3 · 魅力+5 · 现金+¥1.2万', run: (st) => { st.finance.cash += 12000; return { text: '沉淀下上万精准粉丝，连猎头和投资人都开始关注你的专栏！', deltas: applyStatDelta(st, { intellect: 3, charm: 5, mood: 5 }) }; } },
          { title: '怕被同事领导认出来，果断设成仅自己可见', tag: '低调求稳', desc: '闷声发财不惹是非，守住安稳日常。', preview: '心态+4 · 精力+4', run: (st) => ({ text: '深藏功与名，关掉通知安心过自己的小日子。', deltas: applyStatDelta(st, { mood: 4, energy: 4 }) }) }
        ]
      },
      {
        isMilestone: false, logTag: '时代浪潮', badge: '🤖 行业剧变·AI 转型',
        title: 'AI 工具席卷全行业：同事都在焦虑会被替代！',
        desc: '公司宣布下季度全面考核人效提升，传统岗位人人自危，你打算如何应对？',
        choices: [
          { title: '自费报高阶实战课 + 重构自己的工作流', tag: '降维打击', desc: '花 ¥4,000 武装自己，成为部门最懂 AI 的效率天花板！', preview: '花¥4千 · 智力+5 · 绩效+12 · 薪资+6%', disabled: s.finance.cash < 4000, disabledTip: '现金需≥4千', run: (st) => { st.finance.cash -= 4000; if (st.career.hasJob) { st.career.performance = clamp((st.career.performance || 50) + 12, 0, 100); st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.06); } return { text: '用自动化工作流把三天活压缩到两小时，直接晋升部门核心骨干！', deltas: applyStatDelta(st, { intellect: 5, mood: 5 }) }; } },
          { title: '在团队内发起 AI 提效分享会抢占话语权', tag: '借势上位', desc: '把个人经验变成团队方法论，顺带拉满领导好感！', preview: '情商+5 · 智力+3 · 魅力+2', run: (st) => ({ text: '一场精彩内部分享让大领导眼前一亮，点名让你负责创新小组！', deltas: applyStatDelta(st, { eq: 5, intellect: 3, charm: 2, mood: 4 }) }) },
          { title: '保持定力深耕人情沟通与不可替代的线下经验', tag: '以不变应万变', desc: 'AI 再强也替代不了人与人的信任与担当。', preview: '情商+4 · 心态+4 · 健康+2', run: (st) => ({ text: '大客户只认你这个人，业绩反而稳稳逆势上涨！', deltas: applyStatDelta(st, { eq: 4, mood: 4, health: 2 }) }) }
        ]
      },
      {
        isMilestone: false, logTag: '社区生活', badge: '🏘️ 邻里风波·物业维权',
        title: '小区物业乱收停车费、绿化荒废，业主群彻底炸锅！',
        desc: '几百户业主在群里刷屏维权，有人推举你当业主委员会代表出面谈判。',
        choices: [
          { title: '整理账目证据牵头依法维权更换优质物业！', tag: '硬核担当', desc: '费心费力但大获全胜，小区口碑与房价双双上涨！', preview: '情商+5 · 魅力+4 · 房产增值5% · 精力-5', run: (st) => { for (const h of st.assets.houses) h.currentValue = roundInt(h.currentValue * 1.05); return { text: '你条理清晰依法维权大获全胜！新物业进驻后小区焕然一新，房价都涨了！', deltas: applyStatDelta(st, { eq: 5, charm: 4, energy: -5, mood: 6 }) }; } },
          { title: '理性在群里出谋划策，写好投诉模板供大家使用', tag: '幕后军师', desc: '既推动问题解决，又不用站在风口浪尖耗神！', preview: '智力+3 · 情商+3 · 心态+3', run: (st) => ({ text: '你起草的规范投诉函直击要害，物业很快乖乖退费整改！', deltas: applyStatDelta(st, { intellect: 3, eq: 3, mood: 3 }) }) },
          { title: '静音业主群，不掺和是非图个清静', tag: '佛系护肝', desc: '省下时间锻炼陪伴家人，远离口水战。', preview: '精力+4 · 心态+3', run: (st) => ({ text: '眼不见心不烦，泡壶茶看书比吵架舒服多了。', deltas: applyStatDelta(st, { energy: 4, mood: 3 }) }) }
        ]
      },
      {
        isMilestone: false, logTag: '职场百态', badge: '🧑‍💻 职场带教·00后新人',
        title: '领导把一位个性十足的 00 后名校新人交给你带！',
        desc: '小伙子聪明绝顶但到点准时下班、敢在周会上直接怼总监，全组都在看你怎么带他。',
        choices: [
          { title: '因材施教、放权赋能，把他培养成左膀右臂！', tag: '伯乐眼光', desc: '尊重年轻人的边界感，用成果说话不搞画饼！', preview: '情商+5 · 绩效+10 · 心态+5', run: (st) => { if (st.career.hasJob) st.career.performance = clamp((st.career.performance || 50) + 10, 0, 100); return { text: '新人对你服服帖帖，联手攻克核心难题，成了你最铁的职场盟友！', deltas: applyStatDelta(st, { eq: 5, mood: 5 }) }; } },
          { title: '请他喝咖啡坦诚复盘职场生存之道', tag: '真诚前辈', desc: '既保护他的锐气，也教他避开不必要的明枪暗箭。', preview: '情商+4 · 魅力+3 · 花¥200', run: (st) => { st.finance.cash -= 200; return { text: '年轻人听完若有所思，逢人就夸你是全公司最靠谱的好导师！', deltas: applyStatDelta(st, { eq: 4, charm: 3, mood: 4 }) }; } },
          { title: '公事公办严格按制度考核，不操多余的心', tag: '边界清晰', desc: '省心省力，把精力留给自己的核心KPI。', preview: '精力+3 · 智力+2', run: (st) => ({ text: '权责分明省了不少口舌，自己按部就班稳步推进业务。', deltas: applyStatDelta(st, { energy: 3, intellect: 2 }) }) }
        ]
      }
    );

    if (s.romance && s.romance.partner) {
      pool.push({
        isMilestone: false, tone: 'bad', logTag: '情感考验', badge: '💌 情感插曲·旧人来信',
        title: '多年未联系的初恋/旧相识深夜发来消息：“最近过得好吗？”',
        desc: '屏幕亮起的一瞬间往事浮上心头，身旁伴侣正在客厅看电视，你怎么处理？',
        choices: [
          { title: '大方给伴侣看一眼并礼貌简短回复划清界限', tag: '坦荡忠诚', desc: '不给任何误会留缝隙，伴侣对你的信任与安全感爆棚！', preview: '伴侣感情+10 · 支持度+4 · 心态+5', run: (st) => { st.romance.partner.affection = clamp(st.romance.partner.affection + 10, 0, 100); st.romance.partner.support = clamp(st.romance.partner.support + 4, 0, 100); return { text: '你的坦荡让伴侣满眼温柔，家庭安全感稳如泰山！', deltas: applyStatDelta(st, { mood: 5, eq: 3 }) }; } },
          { title: '已读不回直接删掉对话框，过去就让它过去', tag: '干脆利落', desc: '不耽误彼此，也不制造多余波澜。', preview: '心态+4 · 情商+2', run: (st) => ({ text: '平静放下手机继续陪伴侣追剧，珍惜眼前人才是真智慧。', deltas: applyStatDelta(st, { mood: 4, eq: 2 }) }) },
          { title: '鬼使神差背着伴侣聊了半宿叙旧……', tag: '危险试探', desc: '大概率被伴侣察觉引发冷战信任危机！', preview: '伴侣感情-15 · 心态-6', run: (st) => { st.romance.partner.affection = clamp(st.romance.partner.affection - 15, 0, 100); return { text: '纸终究包不住火，伴侣看到记录大发雷霆，家里冷战了整整半个月！', deltas: applyStatDelta(st, { mood: -6, eq: -2 }) }; } }
        ]
      });
    }

    if (s.career && s.career.hasJob && !s.career.isRetired && s.career.trackId !== 'freelance') {
      pool.push({
        isMilestone: false, logTag: '职场抉择', badge: '🎯 猎头挖角·高薪诱惑',
        title: '竞品公司猎头开出 +25% 薪资挖你过去带新业务！',
        desc: '新平台给钱大方但业务刚起步有风险，老东家熟悉安稳但涨薪慢，怎么选？',
        choices: [
          { title: '果断接下 Offer 跳槽冲刺高薪！', tag: '勇敢跃迁', desc: '薪资直接暴涨 22%，但新环境适应期精力消耗加大！', preview: '薪资+22% · 精力-8 · 情商+2', run: (st) => { st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.22); st.career.performance = 62; return { text: `跳槽成功！季薪直接跃升至 ${fmtMoney(st.career.quarterlySalary)}，迈上新台阶！`, deltas: applyStatDelta(st, { energy: -8, eq: 2, mood: 6 }) }; } },
          { title: '拿着外部 Offer 巧妙和现老板谈留任加薪', tag: '以退为进', desc: '高情商博弈：72% 概率留任并喜提 +12% 涨薪！', preview: '72%原岗涨薪12% · 情商+4', run: (st) => { if (Math.random() < 0.72) { st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.12); return { text: '老板生怕你走人，当场批了 12% 留任涨薪外加年终倾斜！', deltas: applyStatDelta(st, { eq: 4, mood: 7 }) }; } return { text: '老板虽没松口涨薪，但承诺年底优先给你晋升名额。', deltas: applyStatDelta(st, { eq: 3, mood: 1 }) }; } },
          { title: '婉拒挖角，守住老东家的安稳与人脉积累', tag: '稳扎稳打', desc: '不冒新业务折戟风险，生活节奏更从容。', preview: '心态+4 · 健康+3 · 绩效+5', run: (st) => { st.career.performance = clamp((st.career.performance || 50) + 5, 0, 100); return { text: '半年后听说那家竞品新业务裁撤，你暗自庆幸自己判断冷静！', deltas: applyStatDelta(st, { mood: 4, health: 3 }) }; } }
        ]
      });
    }

    if (!Array.isArray(s.flags.recentStoryTitles)) s.flags.recentStoryTitles = [];
    const freshStories = pool.filter(ev => !s.flags.recentStoryTitles.includes(ev.title));
    const chosenStory = pick(freshStories.length ? freshStories : pool);
    s.flags.recentStoryTitles = [chosenStory.title, ...s.flags.recentStoryTitles].slice(0, 12);
    return chosenStory;
  }

  // =========================================================================
  // 8. 核心推进控制（含全阶段随机意外/事故/奇遇引擎）
  // =========================================================================
  function rollQuarterIncident(s) {
    // 约 45% 概率触发当季随机意外（含职场/家庭/健康/奇遇，有好有坏，随年龄、体态、颜值与资产动态触发）
    if (Math.random() > 0.45) return null;
    ensureV22State(s);
    const pool = [];
    const b = s.body || { height: 170, weight: 65, looks: 65, fitScore: 50 };
    const sh = getBodyShape(s);

    if (s.age <= 5) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '长辈寿宴发大红包', text: '你在酒席上乖巧拜年逗乐全场，长辈们笑呵呵塞来厚红包！', apply: (st) => { const g = roundInt(rand(1200, 4500)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 5, 0, 100); return `+${fmtMoneyShort(g)} · 心态+5`; } },
        { good: true, tag: '意外奇遇', title: '拍童装宣传照获酬劳', text: '在公园玩耍被摄影师看中，客串了本地童装海报小模特！', apply: (st) => { const g = roundInt(rand(1800, 4800)); st.finance.cash += g; st.stats.charm = clamp(st.stats.charm + 4, 0, 100); adjustBody(st, { looks: 2 }); return `+${fmtMoneyShort(g)} · 魅力+4 · 颜值+2`; } },
        { good: false, tag: '意外事故', title: '半夜突发高烧进急诊', text: '换季病毒来袭烧到39.5℃，爸妈连夜抱你去医院挂水才退烧。', apply: (st) => { st.stats.health = clamp(st.stats.health - 5, 18, 100); st.stats.mood = clamp(st.stats.mood - 3, 12, 100); return '健康-5 · 心态-3'; } },
        { good: false, tag: '突发意外', title: '滑梯淘气摔破膝盖', text: '小区玩滑梯太猛蹭破一大块皮，涂碘伏哭得撕心裂肺。', apply: (st) => { st.stats.health = clamp(st.stats.health - 3, 18, 100); st.stats.mood = clamp(st.stats.mood - 4, 12, 100); return '健康-3 · 心态-4'; } }
      );
    } else if (s.age <= 14) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '作文/奥赛斩获市级奖', text: '随手投稿的作品竟然拿了市级大奖，学校颁发荣誉证书和奖金！', apply: (st) => { st.finance.cash += 2000; st.stats.intellect = clamp(st.stats.intellect + 4, 0, 100); st.stats.mood = clamp(st.stats.mood + 6, 0, 100); return '+¥2,000 · 智力+4'; } },
        { good: true, tag: '意外奇遇', title: '猛蹿个子长高一截！', text: '这季顿顿喝牛奶打篮球，突然比同桌高了半个头！', apply: (st) => { st.body.adultHeightPot = +Math.min(st.gender === '女' ? 182 : 196, st.body.adultHeightPot + 1.2).toFixed(1); st.body.height = getGrowthCurveHeight(st.age, st.gender, st.body.adultHeightPot); adjustBody(st, { fit: 5 }); return '身高潜力+1.2cm · 体能+5'; } },
        { good: true, tag: '意外奇遇', title: '帮邻居寻回爱犬获重谢', text: '放学路上帮隔壁阿姨找回走丢的柯基，阿姨硬塞给你一笔谢礼！', apply: (st) => { st.finance.cash += 1500; st.stats.eq = clamp(st.stats.eq + 3, 0, 100); return '+¥1,500 · 情商+3'; } },
        { good: false, tag: '意外事故', title: '骑自行车摔车轻度骨折', text: '下坡刹车不及连人带车翻进草丛，打石膏在家休养了大半个月。', apply: (st) => { st.stats.health = clamp(st.stats.health - 6, 18, 100); st.stats.mood = clamp(st.stats.mood - 4, 12, 100); return '健康-6 · 心态-4'; } },
        { good: false, tag: '突发意外', title: '零食奶茶暴饮暴食长胖', text: '放学天天校门口炸串配奶茶，体检单亮出微胖提示！', apply: (st) => { adjustBody(st, { weightDelta: 2.2, looks: -1 }); return '体重+2.2kg · 颜值-1'; } },
        { good: false, tag: '突发意外', title: '近视加深配镜+考试失常', text: '黑板越看越模糊导致月考看错两道大题，回家挨了一顿批。', apply: (st) => { st.stats.mood = clamp(st.stats.mood - 5, 12, 100); st.stats.health = clamp(st.stats.health - 2, 18, 100); return '心态-5 · 健康-2'; } }
      );
    } else if (s.age <= 17) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '模考黑马逆袭上红榜', text: '突然打通数理任督二脉，一次模考猛进八十名惊呆班主任！', apply: (st) => { st.stats.intellect = clamp(st.stats.intellect + 4, 0, 100); st.stats.mood = clamp(st.stats.mood + 7, 0, 100); return '智力+4 · 心态+7'; } },
        { good: true, tag: '意外奇遇', title: '青春期张开了！颜值气质暴涨', text: '褪去婴儿肥五官立体起来，加上坚持运动，连隔壁班都在打听你的名字！', apply: (st) => { adjustBody(st, { looks: 5, weightSmart: 'sculpt' }); st.stats.charm = clamp(st.stats.charm + 4, 0, 100); return '颜值+5 · 魅力+4'; } },
        { good: true, tag: '意外奇遇', title: '收到暗恋对象的加油纸条', text: '课桌抽屉里多了一瓶热牛奶和一张工整小纸条，整季动力爆棚！', apply: (st) => { st.stats.mood = clamp(st.stats.mood + 9, 0, 100); st.stats.charm = clamp(st.stats.charm + 3, 0, 100); return '心态+9 · 魅力+3'; } },
        { good: false, tag: '意外事故', title: '熬夜刷题爆痘+急性胃炎', text: '空腹喝冰咖啡硬扛到凌晨两点，不仅胃痛挂急诊还爆了一脸青春痘。', apply: (st) => { st.stats.health = clamp(st.stats.health - 6, 18, 100); adjustBody(st, { looks: -3 }); return '健康-6 · 颜值-3'; } },
        { good: false, tag: '突发意外', title: '体育课崴脚韧带拉伤', text: '抢篮板落地踩到别人脚面，拄着拐杖单脚跳去教室上了一周课。', apply: (st) => { st.stats.health = clamp(st.stats.health - 5, 18, 100); adjustBody(st, { fit: -5 }); return '健康-5 · 体能-5'; } }
      );
    } else if (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd') {
      pool.push(
        { good: true, tag: '意外奇遇', title: '顺手刮彩票喜提小头奖', text: '校门口随手买张刮刮乐竟然刮出大奖，室友们起哄让你请吃火锅！', apply: (st) => { const g = roundInt(rand(8000, 28000)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return `+${fmtMoneyShort(g)} · 心态+8`; } },
        { good: true, tag: '意外奇遇', title: '校园街拍出圈登上热搜', text: '图书馆外一组抓拍光影绝佳，评论区狂赞你气质高级，还顺手接了个品牌试穿！', apply: (st) => { st.finance.cash += 6000; adjustBody(st, { looks: 3, style: 4 }); st.stats.charm = clamp(st.stats.charm + 4, 0, 100); return '+¥6,000 · 颜值+3 · 魅力+4'; } },
        { good: true, tag: '意外奇遇', title: '校招偶遇校友大佬内推', text: '学术讲座上一番精彩提问引起校友高管注意，加了微信承诺帮你内推！', apply: (st) => { st.stats.eq = clamp(st.stats.eq + 5, 0, 100); st.stats.mood = clamp(st.stats.mood + 5, 0, 100); return '情商+5 · 心态+5'; } },
        { good: false, tag: '意外事故', title: '笔记本进水主板报废', text: '熬夜写报告手滑打翻奶茶，紧急修电脑+抢救资料花了一大笔！', apply: (st) => { const loss = Math.min(st.finance.cash, 6500); st.finance.cash -= loss; st.stats.mood = clamp(st.stats.mood - 6, 0, 100); return `-${fmtMoneyShort(loss)} · 心态-6`; } },
        { good: false, tag: '突发意外', title: '通宵开黑+宵夜胖了六斤', text: '一整个月半夜点烧烤配冰可乐，上称那一刻整个人呆住了！', apply: (st) => { adjustBody(st, { weightDelta: 3.0, looks: -2, fit: -4 }); return '体重+3kg · 颜值-2'; } },
        { good: false, tag: '突发意外', title: '夜市外卖吃坏突发肠胃炎', text: '半夜上吐下泻室友连夜打车送你挂急诊，再也不敢乱吃路边摊了。', apply: (st) => { st.finance.cash -= 1200; st.stats.health = clamp(st.stats.health - 6, 15, 100); adjustBody(st, { weightDelta: -1.5 }); return '-¥1,200 · 健康-6'; } }
      );
    } else if (!s.career.isRetired) {
      // 成年人专属：与房、车、伴侣、工作、创业、体态颜值紧密挂钩的好坏意外！
      if (sh.key === 'fit' || b.looks >= 78) {
        pool.push(
          { good: true, tag: '意外奇遇', title: '自律好身材被街拍/甲方狂赞！', text: '穿衣显瘦精气神拉满，不仅路人频频回头，谈客户签单都顺风顺水！', apply: (st) => { const g = roundInt(rand(8000, 22000)); st.finance.cash += g; st.stats.charm = clamp(st.stats.charm + 4, 0, 100); return `+${fmtMoneyShort(g)} · 魅力+4`; } }
        );
      }
      if (sh.key === 'fat' || sh.key === 'obese') {
        pool.push(
          { good: false, tag: '意外事故', title: '体检亮红灯：中度脂肪肝与三高预警', text: '医生指着报告单严肃提醒：“再不减重锻炼，后面住院费够办十张私教卡了！”', apply: (st) => { st.finance.cash -= 3800; st.stats.health = clamp(st.stats.health - 7, 5, 100); st.stats.mood = clamp(st.stats.mood - 4, 0, 100); return '检查-¥3,800 · 健康-7'; } }
        );
      }
      if (s.assets.houses.length > 0) {
        pool.push(
          { good: true, tag: '房产大事', title: '名下房产划入新地铁+名校片区！', text: '市政规划正式公示，你的房子一夜成为香饽饽，估值直接跳涨14%！', apply: (st) => { const h = pick(st.assets.houses); const gain = roundInt(h.currentValue * 0.14); h.currentValue += gain; st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return `房产+${fmtMoneyShort(gain)}`; } },
          { good: false, tag: '房产大事', title: '楼上爆管漏水泡坏地板', text: '出差回家发现天花板滴水，跟物业和邻居扯皮维修折腾了半个月。', apply: (st) => { const cost = roundInt(rand(6000, 18000)); st.finance.cash -= cost; st.stats.mood = clamp(st.stats.mood - 5, 0, 100); return `维修-${fmtMoneyShort(cost)} · 心态-5`; } }
        );
      } else {
        pool.push({ good: false, tag: '突发意外', title: '房东突然毁约涨租逼搬家', text: '周末顶着大太阳找中介打包搬家，深深体会到“有套自己的房多重要”！', apply: (st) => { st.finance.cash -= 4500; st.stats.mood = clamp(st.stats.mood - 5, 0, 100); return '搬家-¥4,500 · 心态-5'; } });
      }
      if (s.assets.cars.length > 0) {
        pool.push(
          { good: false, tag: '车产大事', title: '早高峰遭遇连环追尾剐蹭事故', text: '万幸人没事！但保险理赔加自费修车折腾了好几天，明年保费还涨了。', apply: (st) => { const cost = roundInt(rand(4500, 16000)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 3, 0, 100); st.stats.mood = clamp(st.stats.mood - 5, 0, 100); return `修车-${fmtMoneyShort(cost)} · 健康-3`; } },
          { good: true, tag: '车产大事', title: '摇中稀有靓号/新能源补贴到账', text: '运气爆棚！购车/用车地方消费券补贴审核通过，直接打款到账！', apply: (st) => { const g = roundInt(rand(8000, 22000)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 5, 0, 100); return `补贴+${fmtMoneyShort(g)}`; } }
        );
      }
      if (s.romance.partner) {
        pool.push(
          { good: true, tag: '伴侣大事', title: `爱人${s.romance.partner.name}升职发大奖金！`, text: `伴侣在单位表现抢眼拿到一笔丰厚奖金，开心拉你去吃高档日料庆祝！`, apply: (st) => { const b = roundInt(st.romance.partner.quarterlyIncome * 0.65); st.finance.cash += b; st.romance.partner.quarterlyIncome = roundInt(st.romance.partner.quarterlyIncome * 1.12); st.romance.partner.affection = clamp(st.romance.partner.affection + 6, 0, 100); return `家庭+${fmtMoneyShort(b)} · 伴侣涨薪`; } },
          { good: false, tag: '伴侣大事', title: '伴侣家中长辈突发住院需周转', text: '岳父母/公婆突发急病住院，你二话不说出钱出力跑前跑后，虽破财但赢得全家人敬重。', apply: (st) => { const cost = roundInt(rand(15000, 42000)); st.finance.cash -= cost; st.romance.partner.affection = clamp(st.romance.partner.affection + 8, 0, 100); st.romance.partner.support = clamp(st.romance.partner.support + 5, 0, 100); return `支出-${fmtMoneyShort(cost)} · 感情+8`; } }
        );
      }
      if (s.finance.ventures.length > 0) {
        pool.push(
          { good: true, tag: '创业大事', title: '旗下产品意外冲上热搜爆单！', text: '一位头部博主自来水推荐了你的产品，订单暴涨，公司估值直接大涨22%！', apply: (st) => { const v = pick(st.finance.ventures); const add = roundInt(v.valuation * 0.22); v.valuation = Math.min(v.growthCap, v.valuation + add); st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return `估值+${fmtMoneyShort(add)}`; } },
          { good: false, tag: '创业大事', title: '供应链断货+客诉公关风波', text: '上游供应商临时掉链子引发一批差评，你连夜飞去工厂盯产并赔付安抚客户。', apply: (st) => { const v = pick(st.finance.ventures); const cost = roundInt(Math.min(180000, Math.max(12000, v.valuation * 0.05))); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 4, 0, 100); return `赔付-${fmtMoneyShort(cost)} · 健康-4`; } }
        );
      }
      if (s.career && s.career.hasJob && !s.career.isRetired && s.career.trackId !== 'freelance') {
        pool.push(
          { good: false, tag: '职场变故', title: '公司架构调整：突遭裁员（获 N+1 赔偿）', text: 'HR 突然约谈通知业务线收缩，你拿到一笔 N+1 离职补偿，现在可以重新求职或直接转轨创业！', apply: (st) => { const comp = roundInt(st.career.quarterlySalary * rand(1.2, 2.4)); st.finance.cash += comp; st.career.hasJob = false; st.career.trackId = 'freelance'; st.career.title = '待业 / 自由职业'; st.career.quarterlySalary = 0; st.stats.mood = clamp(st.stats.mood - 8, 0, STAT_CAPS.mood); return `获赔+${fmtMoneyShort(comp)} · 离职`; } },
          { good: true, tag: '职场奇遇', title: '遇伯乐高管赏识 · 破格提拔加薪！', text: '你在关键复盘会上提出直击痛点的方案，大老板拍板给你加薪 16% 并提拔带团队！', apply: (st) => { st.career.quarterlySalary = roundInt(st.career.quarterlySalary * 1.16); st.career.level = Math.min(4, (st.career.level || 0) + 1); st.stats.mood = clamp(st.stats.mood + 8, 0, STAT_CAPS.mood); adjustRelation(st, 'biz_partner', 6, '获职场贵人赏识提拔'); return '薪资+16% · 职级+1'; } },
          { good: false, tag: '职场风波', title: '空降奇葩领导 · 团队内卷氛围恶化', text: '新总监天天搞形式主义周报和无意义加班，你身心俱疲、绩效还被压了一档。', apply: (st) => { st.career.performance = clamp((st.career.performance || 50) - 10, 10, 100); st.stats.energy = clamp((st.stats.energy || 75) - 10, 5, STAT_CAPS.energy); st.stats.mood = clamp(st.stats.mood - 6, 0, STAT_CAPS.mood); return '精力-10 · 心态-6 · 绩效↓'; } }
        );
      }
      if (s.romance.partner) {
        pool.push(
          { good: false, tag: '家庭风波', title: `伴侣${s.romance.partner.name}遭遇职场降薪波折`, text: `伴侣所在行业遇冷，收入下调 15%，情绪低落，需要你多安慰鼓励共渡难关。`, apply: (st) => { st.romance.partner.quarterlyIncome = roundInt(st.romance.partner.quarterlyIncome * 0.85); st.romance.partner.affection = clamp(st.romance.partner.affection + 3, 0, 100); st.stats.mood = clamp(st.stats.mood - 4, 0, STAT_CAPS.mood); return '伴侣薪资-15% · 心态-4'; } },
          { good: false, tag: '家庭摩擦', title: '婆媳/岳婿因家务与观念产生分歧', text: '两代人生活习惯不同拌了几句嘴，你夹在中间两头哄，耗了不少心神。', apply: (st) => { adjustRelation(st, 'inlaws', -6, '家庭观念分歧'); adjustRelation(st, 'parents', -4, '家务理念小摩擦'); st.stats.mood = clamp(st.stats.mood - 5, 0, STAT_CAPS.mood); return '亲家关系-6 · 父母-4 · 心态-5'; } }
        );
      }
      if (s.children && s.children.length > 0) {
        const kid = pick(s.children);
        pool.push(
          { good: true, tag: '子女喜报', title: `${kid.name}在学校斩获市级奖项！`, text: `老师在家长群点名表扬 ${kid.name}，你嘴角压都压不住！`, apply: (st) => { kid.intellect = clamp(kid.intellect + 3, 0, 95); kid.happiness = clamp(kid.happiness + 8, 0, 100); st.stats.mood = clamp(st.stats.mood + 7, 0, STAT_CAPS.mood); return `${kid.name}智力+3 · 心态+7`; } },
          { good: false, tag: '子女风波', title: `${kid.name}近期贪玩分心成绩下滑`, text: `班主任私信提醒你多花时间陪陪孩子，别只顾着忙工作。`, apply: (st) => { kid.happiness = clamp(kid.happiness - 4, 0, 100); kid.bond = clamp(kid.bond - 3, 0, 100); st.stats.mood = clamp(st.stats.mood - 4, 0, STAT_CAPS.mood); return `${kid.name}亲密-3 · 心态-4`; } }
        );
      }
      let midlifePool = [];
      if (s.age >= 35 && s.age <= 58) {
        const exNow = typeof b.exercise === 'number' ? b.exercise : 50;
        const dietNow = typeof b.diet === 'number' ? b.diet : 60;
        if (exNow < 48) {
          midlifePool.push(
            { good: false, tag: '中年健康预警', title: '久坐缺乏锻炼：体检亮红灯（脂肪肝/腰椎劳损）', text: '年度体检报告满屏向上箭头，医生看着你的片子直摇头：“再不锻炼，过两年就得常住理疗科了！”', apply: (st) => { const cost = roundInt(rand(2800, 9500)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 7, 5, STAT_CAPS.health); adjustBody(st, { fit: -4, exercise: -3 }); return `理疗-${fmtMoneyShort(cost)} · 健康-7 · 需加强锻炼`; } },
            { good: false, tag: '中年健康预警', title: '爬两层楼气喘胸闷 · 紧急挂号心内科', text: '长期不运动导致心肺机能明显下滑，所幸检查暂无大碍，医生开了一堆处方并勒令你每周至少运动三次。', apply: (st) => { const cost = roundInt(rand(2200, 6500)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 5, 5, STAT_CAPS.health); st.stats.energy = clamp((st.stats.energy || 70) - 8, 5, STAT_CAPS.energy); return `检查-${fmtMoneyShort(cost)} · 健康-5 · 精力-8`; } }
          );
        }
        if (dietNow < 48) {
          midlifePool.push(
            { good: false, tag: '中年饮食预警', title: '长期外卖应酬：痛风/急性胃炎半夜发作', text: '烧烤啤酒配重油外卖终于攒出了大招，半夜疼到冷汗直流挂急诊，以后真得清淡规律吃饭了！', apply: (st) => { const cost = roundInt(rand(3500, 12000)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 7, 5, STAT_CAPS.health); adjustBody(st, { diet: -4 }); return `急诊-${fmtMoneyShort(cost)} · 健康-7 · 饮食预警`; } },
            { good: false, tag: '中年饮食预警', title: '血脂血糖双双超标 · 医生勒令戒夜宵控糖', text: '饭局不断、三餐不规律让代谢明显变慢，体重悄然涨了一圈，饮食健康度告急！', apply: (st) => { st.stats.health = clamp(st.stats.health - 5, 5, STAT_CAPS.health); adjustBody(st, { weightDelta: 1.8, diet: -4 }); st.stats.mood = clamp(st.stats.mood - 4, 0, STAT_CAPS.mood); return '健康-5 · 体重+1.8kg · 心态-4'; } }
          );
        }
        if ((s.career && s.career.hasJob && !s.career.isRetired && !s.career.semiRetired) || s.finance.ventures.length > 0) {
          midlifePool.push(
            { good: false, tag: '工作打扰', title: '周末深夜遭老板/客户夺命连环Call救火', text: '刚陪家人吃上晚饭就被紧急拉会改方案，折腾到凌晨两点，下季可用精力与作息都受了影响！', apply: (st) => { st.flags.workDisturbedQ = st.age * 4 + st.quarter + 1; st.stats.energy = clamp((st.stats.energy || 70) - 9, 5, STAT_CAPS.energy); st.stats.mood = clamp(st.stats.mood - 5, 0, STAT_CAPS.mood); adjustBody(st, { diet: -3, exercise: -3 }); return '下季精力点-1 · 心态-5 · 锻炼/饮食-3'; } },
            { good: false, tag: '工作打扰', title: '难得休假被工作群疯狂@ · 被迫抱着电脑加班', text: '人在景区心在工位，伴侣和孩子颇有微词，你也觉得身心俱疲。', apply: (st) => { st.flags.workDisturbedQ = st.age * 4 + st.quarter + 1; if (st.romance && st.romance.partner) st.romance.partner.affection = clamp(st.romance.partner.affection - 4, 0, 100); st.stats.mood = clamp(st.stats.mood - 4, 0, STAT_CAPS.mood); return '下季精力点-1 · 伴侣感情-4 · 心态-4'; } }
          );
        }
        midlifePool.push(
          { good: false, tag: '中年突发', title: '中年夹心层突发：老家急事与工作排期撞车', text: '一边是家里突发琐事急需处理，一边是手头项目紧逼，你连轴转跑了两头，耗尽半条命。', apply: (st) => { const cost = roundInt(rand(5000, 18000)); st.finance.cash -= cost; st.flags.workDisturbedQ = st.age * 4 + st.quarter + 1; st.stats.energy = clamp((st.stats.energy || 70) - 8, 5, STAT_CAPS.energy); st.stats.mood = clamp(st.stats.mood - 5, 0, STAT_CAPS.mood); return `应急-${fmtMoneyShort(cost)} · 下季精力点-1 · 心态-5`; } },
          { good: false, tag: '中年脱发危机', title: '洗澡满地掉发：发际线肉眼可见后移！', text: '洗完头看着地漏里一大团头发心头一紧，魅力与颜值都在悄悄滑坡！快去「生活」页提前预防、药物治疗、植发或戴假发补救！', apply: (st) => { const curQ = st.age * 4 + (st.quarter || 1); const prev = st.body && st.body.hairPreventUntilQ >= curQ; const drop = prev ? 5 : 12; adjustBody(st, { hair: -drop, looks: prev ? -1 : -3 }); st.stats.charm = clamp(st.stats.charm - (prev ? 1 : 3), 10, STAT_CAPS.charm); st.stats.mood = clamp(st.stats.mood - 4, 0, STAT_CAPS.mood); recomputeDynamicLooks(st); return `发量-${drop} · 魅力-${prev ? 1 : 3} · 心态-4`; } }
        );
        if (exNow >= 65 && dietNow >= 65) {
          midlifePool.push(
            { good: true, tag: '中年自律回报', title: '坚持锻炼与规律饮食 · 体检全绿精力反超年轻人！', text: '同龄人都在保温杯泡枸杞，你却体脂率完美、体检指标全绿，整个人神采奕奕！', apply: (st) => { st.stats.health = clamp(st.stats.health + 4, 0, STAT_CAPS.health); st.stats.mood = clamp(st.stats.mood + 6, 0, STAT_CAPS.mood); adjustBody(st, { looks: 2, fit: 3 }); return '健康+4 · 颜值+2 · 心态+6'; } }
          );
        }
        pool.push(...midlifePool);
      }
      if (midlifePool.length && Math.random() < 0.42) {
        pool.length = 0;
        pool.push(...midlifePool);
      }
      pool.push(
        { good: true, tag: '意外奇遇', title: '见义勇为救人获政府嘉奖', text: '路遇老人落水/险情你果断伸出援手，获评先进个人并奖励现金，朋友圈刷屏点赞！', apply: (st) => { st.finance.cash += 20000; st.stats.charm = clamp(st.stats.charm + 5, 0, STAT_CAPS.charm); st.stats.mood = clamp(st.stats.mood + 8, 0, STAT_CAPS.mood); return '+¥2万 · 魅力+5'; } },
        { good: true, tag: '意外奇遇', title: '公司年会抽中特等奖/意外红包', text: '在一百多号人羡慕的尖叫声中，你稳稳走上台抱走年度超级锦鲤大礼包！', apply: (st) => { const g = roundInt(rand(12000, 35000)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 9, 0, 100); return `+${fmtMoneyShort(g)} · 心态+9`; } },
        { good: true, tag: '意外奇遇', title: '户外运动偶遇隐形大佬结交忘年交', text: '爬山/钓鱼时递了瓶水聊得投机，对方竟是行业前辈，临别给了你几条价值连城的建议！', apply: (st) => { st.stats.eq = clamp(st.stats.eq + 5, 0, 100); st.stats.intellect = clamp(st.stats.intellect + 3, 0, 100); return '情商+5 · 智力+3'; } },
        { good: false, tag: '意外事故', title: '加班疲劳突发急性阑尾炎住院', text: '凌晨腹痛难忍打120做了微创手术，躺病床上才惊觉健康比加班费贵重一万倍。', apply: (st) => { const cost = roundInt(rand(9000, 22000)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 9, 0, 100); st.stats.mood = clamp(st.stats.mood - 5, 0, 100); return `医疗-${fmtMoneyShort(cost)} · 健康-9`; } },
        { good: false, tag: '突发意外', title: '连续应酬熬夜：发际线告急+体重飙升', text: '镜子里黑眼圈深得像熊猫，发际线后移了一截，裤腰还紧了一圈，快去健身和护发回血！', apply: (st) => { adjustBody(st, { weightDelta: 2.6, looks: -3, fit: -5, hair: -8 }); st.stats.charm = clamp(st.stats.charm - 2, 10, STAT_CAPS.charm); recomputeDynamicLooks(st); return '体重+2.6kg · 发量-8 · 魅力-2'; } }
      );
    } else {
      // 退休养老阶段（60-100岁）好坏意外
      pool.push(
        { good: true, tag: '意外奇遇', title: '养老金普调+老单位补发补贴', text: '政策暖心上调养老金基数，每季养老金永久上涨8%，顺带补发一笔慰问金！', apply: (st) => { st.career.quarterlyPension = roundInt(st.career.quarterlyPension * 1.08); st.finance.cash += 12000; st.stats.mood = clamp(st.stats.mood + 7, 0, 100); return '养老金+8% · +¥1.2万'; } },
        { good: true, tag: '意外奇遇', title: '老社区加装电梯+书法展夺冠', text: '出门上下楼轻松多了，你的字画还在全市老年展拿了一等奖！', apply: (st) => { if (st.assets.houses.length) st.assets.houses[0].currentValue = roundInt(st.assets.houses[0].currentValue * 1.08); st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return '心态+8 · 房产增值'; } },
        { good: true, tag: '意外奇遇', title: '银发时尚大片走红成小区气质偶像', text: '坚持锻炼与优雅穿搭让你精神矍铄，年轻人纷纷拍视频夸你是“最飒前辈”！', apply: (st) => { adjustBody(st, { looks: 4, fit: 4 }); st.stats.mood = clamp(st.stats.mood + 9, 0, 100); return '颜值+4 · 体能+4 · 心态+9'; } },
        { good: false, tag: '意外事故', title: '雨天买菜路滑摔倒骨裂住院', text: '幸好路人及时帮忙拨打120，住院调养了整整一季，老来出行千万慢走！', apply: (st) => { const cost = hasItem(st, 'elder_vip') ? 5000 : 24000; st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - (hasItem(st, 'elder_vip') ? 5 : 10), 0, 100); return `住院-${fmtMoneyShort(cost)} · 健康-${hasItem(st, 'elder_vip') ? 5 : 10}`; } },
        { good: false, tag: '突发意外', title: '季节交替血压骤升急诊观察', text: '医生严厉叮嘱少盐少油按时吃药，子女吓得赶紧给你买了一堆监测仪。', apply: (st) => { st.finance.cash -= 6500; st.stats.health = clamp(st.stats.health - 6, 0, 100); return '医疗-¥6,500 · 健康-6'; } }
      );
    }

    // v5.6 合并分阶段扩展突发事件池，并把防重记忆窗口从 6 扩大到 18
    const extraKey = s.age <= 5 ? 'child'
      : (s.age <= 17 ? 'school'
      : ((s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd') ? 'uni'
      : (s.age < 60 && !s.career.isRetired ? 'adult' : 'retired')));
    const extraList = (EXTRA_INCIDENTS && EXTRA_INCIDENTS[extraKey]) || [];
    for (const ex of extraList) {
      pool.push({
        good: ex.good, tag: ex.tag, title: ex.title, text: ex.text,
        apply: (st) => {
          const fx = ex.fx || {};
          const notes = [];
          if (fx.cash) {
            const c = fx.cash < 0 && st.age < 18 ? Math.max(-st.finance.cash, fx.cash) : fx.cash;
            st.finance.cash += c;
            if (c !== 0) notes.push(`${c > 0 ? '+' : '-'}${fmtMoneyShort(Math.abs(c))}`);
          }
          const statFx = {};
          for (const k of ['health', 'intellect', 'eq', 'charm', 'mood', 'energy']) {
            if (fx[k]) statFx[k] = fx[k];
          }
          const stTxt = applyStatDelta(st, statFx);
          if (stTxt) notes.push(stTxt);
          const bodyFx = {};
          for (const k of ['looks', 'exercise', 'diet', 'hair', 'fit']) {
            if (fx[k]) bodyFx[k] = fx[k];
          }
          const bTxt = Object.keys(bodyFx).length ? adjustBody(st, bodyFx) : '';
          if (bTxt) notes.push(bTxt);
          return notes.join(' · ') || '人生小插曲';
        }
      });
    }

    if (!Array.isArray(s.flags.recentIncidentTitles)) s.flags.recentIncidentTitles = [];
    const freshPool = pool.filter(p => !s.flags.recentIncidentTitles.includes(p.title));
    const picked = pick(freshPool.length ? freshPool : pool);
    s.flags.recentIncidentTitles = [picked.title, ...s.flags.recentIncidentTitles].slice(0, 18);
    let impact = picked.apply(s);
    if (!picked.good && s.age < 18 && s.origin && (s.origin.familyAssets || 0) > 0) {
      const famLoss = Math.min(s.origin.familyAssets, roundInt(rand(800, 4200)));
      if (famLoss > 0) {
        s.origin.familyAssets = Math.max(0, s.origin.familyAssets - famLoss);
        impact = [impact, `父母家底-${fmtMoneyShort(famLoss)}`].filter(Boolean).join(' · ');
      }
    }
    addLog(s, picked.tag, picked.title, picked.text, impact);
    return { good: picked.good, title: picked.title, text: picked.text, impact };
  }

  function executeChoice(choiceIdx, silent = false) {
    if (!state || state.phase !== 'playing') return;
    const ev = state.currentEvent;
    if (!ev || !ev.choices[choiceIdx]) return;
    const ch = ev.choices[choiceIdx];
    if (ch.disabled) return;

    const ledger = ensureYearLedger(state);
    const beforeSnap = captureMetricsSnapshot(state);
    const prevAge = state.age, prevQ = state.quarter, prevNW = beforeSnap.netWorth;
    const cashBeforeChoice = state.finance.cash;

    const meta = calcChoiceMeta(state, ev, ch);
    let res;
    const isProbRoll = !meta.fixed && meta.successRate < 100;
    const rollPassed = !isProbRoll || (Math.random() * 100 < meta.successRate);

    if (rollPassed) {
      res = ch.run(state) || { text: '充实平淡的一季过去了。', deltas: '' };
      const bonusParts = [];
      if (meta.energyCost) {
        const enTxt = applyStatDelta(state, { energy: meta.energyCost });
        if (enTxt) bonusParts.push(enTxt);
      }
      if (isProbRoll) {
        if (meta.pathKey === 'exam' || meta.pathKey === 'edu') {
          if (state.education) state.education.studyEffort = clamp(state.education.studyEffort + 2, 0, 100);
        } else if (meta.pathKey === 'research') {
          const rTxt = applyStatDelta(state, { intellect: 1 });
          if (rTxt) bonusParts.push(rTxt);
        } else if (meta.pathKey === 'career') {
          const relT = adjustRelation(state, 'biz_partner', 2, '职场表现亮眼赢得赏识') || adjustRelation(state, 'friends', 2, '职场口碑提升');
          if (relT) bonusParts.push(relT);
        } else if (meta.pathKey === 'business') {
          const relT = adjustRelation(state, 'biz_partner', 3, '合作项目进展顺利');
          if (relT) bonusParts.push(relT);
        } else if (meta.pathKey === 'social') {
          const relT = adjustRelation(state, 'friends', 3, '社交聚会拉近距离');
          const bT = adjustRelation(state, 'bestie', 2, '常联系感情更铁');
          if (relT) bonusParts.push(relT);
          if (bT) bonusParts.push(bT);
        }
        res.text = `【判定成功 · ${meta.successRate}%】${res.text}`;
      }
      if (bonusParts.length) {
        res.deltas = [res.deltas, ...bonusParts].filter(Boolean).join(' · ');
      }
    } else {
      // 判定未达预期：根据路线与解法给出贴合实际的受挫/折中结果
      const failParts = [];
      if (meta.pathKey === 'money_fix') {
        const spent = roundInt((ch.cost || 3000) * 0.8);
        state.finance.cash -= spent;
        failParts.push(`现金-${fmtMoneyShort(spent)}`);
        const stTxt = applyStatDelta(state, { mood: -2, energy: -3 });
        if (stTxt) failParts.push(stTxt);
        res = {
          tag: '消灾受阻',
          text: `【未完全摆平 · ${meta.successRate}%】花了 ${fmtMoney(spent)} 虽稳住了大局，但对方临时加码仍留下些许波折。`,
          deltas: failParts.join(' · ')
        };
      } else if (meta.pathKey === 'favor_fix') {
        const rk = ch.favorRelKey || 'friends';
        const rTxt = adjustRelation(state, rk, -4, '托人办事未完全成事');
        if (rTxt) failParts.push(rTxt);
        const stTxt = applyStatDelta(state, { mood: -3, energy: -4 });
        if (stTxt) failParts.push(stTxt);
        res = {
          tag: '人脉受挫',
          text: `【请人帮忙未果 · ${meta.successRate}%】对方尽力帮你斡旋但未能完全压下风波，既欠了半份人情又耗了些精力。`,
          deltas: failParts.join(' · ')
        };
      } else {
        const stTxt = applyStatDelta(state, { mood: -3, energy: Math.min(-3, meta.energyCost || -4) });
        if (stTxt) failParts.push(stTxt);
        if (meta.pathKey === 'business') {
          const loss = state.age >= 18 ? roundInt(Math.min(Math.max(1500, state.finance.cash * 0.02), 18000)) : 0;
          if (loss > 0) { state.finance.cash -= loss; failParts.push(`试错-${fmtMoneyShort(loss)}`); }
          const rTxt = adjustRelation(state, 'biz_partner', -2, '方案受挫引发合作分歧');
          if (rTxt) failParts.push(rTxt);
        } else if (meta.pathKey === 'social') {
          const rTxt = adjustRelation(state, 'friends', -2, '场合略显冷场');
          if (rTxt) failParts.push(rTxt);
        } else if (meta.pathKey === 'exam' || meta.pathKey === 'edu' || meta.pathKey === 'research') {
          const expTxt = applyStatDelta(state, { intellect: 1 });
          if (expTxt) failParts.push(expTxt);
        }
        res = {
          tag: `${meta.pathLabel}受挫`,
          text: `【判定未达预期 · 成功率${meta.successRate}%】受当前「${meta.attrText}」与精力状态影响，这次「${ch.title}」未能如愿拿下，好在攒下了实战经验。`,
          deltas: failParts.join(' · ')
        };
      }
    }
    if (state.age < 18 && meta.pathKey === 'medical' && /特需|专家|住院/.test(ch.title || '')) {
      const medCost = Math.min(state.origin.familyAssets || 0, roundInt(rand(2200, 5800)));
      if (medCost > 0) {
        state.origin.familyAssets = Math.max(0, state.origin.familyAssets - medCost);
        res.deltas = [res.deltas, `父母家底-${fmtMoneyShort(medCost)}`].filter(Boolean).join(' · ');
      }
    }
    if (meta.recentMode) {
      state.flags.recentActionMode = meta.recentMode;
      state.flags.recentActionRemain = (meta.recentMode === 'relax' || meta.recentMode === 'entertain') ? 2 : 1;
    }
    syncRelations(state);
    computeLifeStatus(state);
    const choiceCashDelta = roundInt(state.finance.cash - cashBeforeChoice);
    if (choiceCashDelta > 0) ledger.choiceCashIn = (ledger.choiceCashIn || 0) + choiceCashDelta;
    else if (choiceCashDelta < 0) ledger.choiceCashOut = (ledger.choiceCashOut || 0) + Math.abs(choiceCashDelta);

    const logTag = ev.isMilestone ? '里程碑' : (res.tag || ev.logTag || `Q${prevQ}${SEASON_TAG[prevQ]}`);
    addLog(state, logTag, ch.title, res.text, res.deltas);
    if (!Array.isArray(ledger.choiceNotes)) ledger.choiceNotes = [];
    ledger.choiceNotes.push({ quarter: prevQ, tag: logTag, title: ch.title, text: res.text, deltas: res.deltas || '' });

    settleQuarterFinancesAndLife(state);
    const cashBeforeInc = state.finance.cash;
    const incident = ev.isMilestone ? null : rollQuarterIncident(state);
    if (incident) {
      const incCashDelta = roundInt(state.finance.cash - cashBeforeInc);
      if (incCashDelta > 0) ledger.choiceCashIn = (ledger.choiceCashIn || 0) + incCashDelta;
      else if (incCashDelta < 0) ledger.choiceCashOut = (ledger.choiceCashOut || 0) + Math.abs(incCashDelta);
    }
    advanceEconomy(state);
    checkAchievements(state);

    const cf = state.finance.lastQuarterCashflow || { income: 0, expense: 0, livingExpense: 0, loanPay: 0, investDelta: 0, fundFloat: 0, stockFloat: 0, projectFloat: 0, assetFloat: 0, detail: [] };
    ledger.income = (ledger.income || 0) + (cf.income || 0);
    ledger.expense = (ledger.expense || 0) + (cf.expense || 0);
    ledger.livingExpense = (ledger.livingExpense || 0) + (cf.livingExpense || 0);
    ledger.loanPay = (ledger.loanPay || 0) + (cf.loanPay || 0);
    ledger.fundFloat = (ledger.fundFloat || 0) + (cf.fundFloat || 0);
    ledger.stockFloat = (ledger.stockFloat || 0) + (cf.stockFloat || 0);
    ledger.projectFloat = (ledger.projectFloat || 0) + (cf.projectFloat || 0);
    ledger.assetFloat = (ledger.assetFloat || 0) + (cf.assetFloat || 0);

    const afterQSnap = captureMetricsSnapshot(state);
    const qDelta = diffMetrics(beforeSnap, afterQSnap, `${prevAge}岁Q${prevQ} 变化`);
    state.flags.lastDelta = qDelta;
    state.flags.lastQuarterFeedback = {
      age: prevAge, quarter: prevQ, choiceTitle: ch.title, resultText: res.text, deltas: res.deltas,
      nwDiff: afterQSnap.netWorth - prevNW, cashflow: cf, incident, delta: qDelta
    };

    if (state.stats.health <= 0) {
      finishLife(state, state.age < 55 ? '因长期劳累与健康透支，遗憾早逝' : '油尽灯枯，在亲友陪伴下走完人生旅程');
      return;
    }

    let finishedYear = false;
    if (state.quarter < 4) {
      state.quarter += 1;
    } else {
      if (state.age >= 100) {
        unlockAch(state, 'centenarian');
        finishLife(state, '寿登期颐，百岁圆满！走完了波澜壮阔的世纪人生');
        return;
      }
      finishedYear = true;
      state.quarter = 1;
      advanceAnnualAging(state);
      checkAchievements(state);
      if (state.stats.health <= 0) {
        finishLife(state, '岁月静逝，安详辞世');
        return;
      }
      const afterYearSnap = captureMetricsSnapshot(state);
      state.flags.lastYearReport = buildAnnualReport(state, ledger, prevAge, afterYearSnap);
      state.flags.lastDelta = state.flags.lastYearReport.delta;
      state.flags.lastQuarterFeedback.delta = diffMetrics(beforeSnap, afterYearSnap, `${prevAge}岁Q4→${state.age}岁`);
      state.flags.yearAccum = createYearLedger(state);
    }

    refreshQuarterAP(state);
    state.currentEvent = buildQuarterEvent(state);
    autoSave(state);
    if (!silent) {
      // v5.2 45岁+开启「一年制」模式时，自动推完本年剩余季度（遇里程碑或离世立即停止）
      if (!finishedYear && state.age >= 45 && state.flags && state.flags.annualPace && state.phase === 'playing') {
        let stepGuard = 0;
        while (state.phase === 'playing' && state.quarter !== 1 && !state.currentEvent.isMilestone && stepGuard++ < 3) {
          executeChoice(pickBalancedChoice(state, stepGuard), true);
        }
        render();
        if (state.flags.lastYearReport && state.quarter === 1) openYearSummaryModal();
        else if (incident) openIncidentModal(incident);
        return;
      }
      render();
      if (finishedYear && state.flags.lastYearReport) openYearSummaryModal();
      else if (incident) openIncidentModal(incident);
    }
  }

  function toggleAnnualPace() {
    if (!state || state.age < 45) return showToast('满 45 岁后可开启「一年制」快速推进！', 'warning');
    if (!state.flags) state.flags = {};
    state.flags.annualPace = !state.flags.annualPace;
    showToast(state.flags.annualPace ? '⚡ 已开启「一年制」：每次抉择自动推完一整年' : '📅 已切回「季度制」：按春夏秋冬逐季推进', 'primary');
    autoSave(state);
    render();
  }

  function pickBalancedChoice(s, stepIdx) {
    const choices = s.currentEvent.choices;
    const valid = choices.map((c, i) => ({ c, i })).filter(({ c }) => !c.disabled && (!c.cost || s.finance.cash >= c.cost));
    if (!valid.length) return 0;
    if (s.stats.health < 56) {
      const heal = valid.find(({ c }) => (c.preview || '').includes('健康+'));
      if (heal) return heal.i;
    }
    if (s.stats.mood < 48) {
      const relax = valid.find(({ c }) => (c.preview || '').includes('心态+'));
      if (relax) return relax.i;
    }
    return valid[stepIdx % valid.length].i;
  }

  function fastForwardYear() {
    if (!state || state.phase !== 'playing') return;
    const targetAge = state.age + 1;
    let steps = 0;
    while (state.phase === 'playing' && state.age < targetAge && steps < 4) {
      if (state.currentEvent && state.currentEvent.isMilestone && steps > 0) {
        showToast('⚡ 已到达重要人生节点，暂停快进请你拍板！', 'warning');
        break;
      }
      executeChoice(pickBalancedChoice(state, steps), true);
      steps++;
    }
    render();
    if (state.phase === 'playing' && state.age >= targetAge && state.flags.lastYearReport) {
      openYearSummaryModal();
    }
  }

  function fastForwardToMilestone() {
    if (!state || state.phase !== 'playing') return;
    if (state.currentEvent && state.currentEvent.isMilestone) {
      showToast('当前已是重大节点，请先做出选择！', 'warning');
      return;
    }
    let steps = 0;
    const startAge = state.age;
    while (state.phase === 'playing' && steps < 24) {
      executeChoice(pickBalancedChoice(state, steps), true);
      steps++;
      if (state.phase !== 'playing') break;
      if (state.currentEvent && state.currentEvent.isMilestone) {
        showToast(`⚡ 已跳至 ${state.age} 岁重大节点！`, 'warning');
        break;
      }
      if (state.age >= 22 && state.stats.health <= 32) {
        showToast('⚠️ 健康值跌至警戒线，已自动暂停快进！', 'error');
        break;
      }
      if (state.age - startAge >= 5 && state.quarter === 1) {
        showToast(`⏩ 已顺势稳健度过 5 年（当前 ${state.age} 岁）`, 'primary');
        break;
      }
    }
    render();
    if (state.phase === 'playing' && state.quarter === 1 && state.flags.lastYearReport) {
      openYearSummaryModal();
    }
  }

  function finishLife(s, reason) {
    s.phase = 'dead';
    s.flags.deathReason = reason;
    const ev = evaluateLife(s);
    if (ev.score >= 9.5) unlockAch(s, 'perfect_life');
    checkAchievements(s);
    recordYearSnapshot(s);
    saveToHallOfFame(s);
    autoSave(s);
    render();
  }

  // =========================================================================
  // 9. 金融、投资、实体、创业、置业、婚恋、子女交互
  // =========================================================================
  function depositDemand(amount) {
    amount = roundInt(amount);
    if (amount <= 0 || state.finance.cash < amount) return showToast('现金不足', 'error');
    state.finance.cash -= amount; state.finance.demandDeposit += amount;
    showToast(`转入活期存款 ${fmtMoney(amount)}`, 'success'); autoSave(state); render();
  }
  function withdrawDemand(amount) {
    amount = roundInt(amount);
    if (amount <= 0 || state.finance.demandDeposit < amount) return showToast('活期余额不足', 'error');
    state.finance.demandDeposit -= amount; state.finance.cash += amount;
    showToast(`已取出 ${fmtMoney(amount)} 至现金`, 'success'); autoSave(state); render();
  }
  function buyTermDeposit(years, amount) {
    amount = roundInt(amount);
    if (amount < 10000) return showToast('定期存单最低1万元起存', 'error');
    if (state.finance.cash < amount) return showToast('现金不足', 'error');
    const cyc = ECONOMY_CYCLES[state.economy];
    const rate = +(cyc.rate + (years === 3 ? 0.012 : 0.004) + (hasTalent(state, 'frugal_master') ? 0.003 : 0)).toFixed(4);
    state.finance.cash -= amount;
    state.finance.termDeposits.push({ id: uid(), name: `${years}年期大额存单`, principal: amount, annualRate: rate, quartersLeft: years * 4, totalQuarters: years * 4 });
    showToast(`存入${years}年定存 ${fmtMoney(amount)}（${(rate * 100).toFixed(2)}%）`, 'success'); autoSave(state); render();
  }
  function withdrawTermDeposit(depId) {
    if (!state || !state.finance || !Array.isArray(state.finance.termDeposits)) return;
    const idx = state.finance.termDeposits.findIndex(d => d.id === depId);
    if (idx === -1) return;
    const dep = state.finance.termDeposits[idx];
    state.finance.termDeposits.splice(idx, 1);
    state.finance.cash += dep.principal;
    addLog(state, '理财', `${dep.name}提前支取`, `已提前取出本金 ${fmtMoney(dep.principal)}，未到期支取无利息收益。`);
    showToast(`已提前支取本金 ${fmtMoney(dep.principal)}（无利息）`, 'warning');
    autoSave(state);
    render();
  }
  function takeLoan(type, amount) {
    if (state.age < 18) return showToast('需满18岁才可借贷', 'warning');
    amount = roundInt(amount);
    const nw = Math.max(0, calcNetWorth(state));
    const maxLimit = type === 'family' ? roundInt(Math.max(30000, state.origin.familyAssets * 0.12))
      : (type === 'business' ? roundInt(Math.max(200000, nw * 0.8 + state.creditScore * 500)) : roundInt(Math.max(80000, state.creditScore * 320 + nw * 0.35)));
    const curDebt = state.finance.loans.filter(l => l.type !== 'mortgage').reduce((s, l) => s + l.remaining, 0);
    if (amount <= 0 || curDebt + amount > maxLimit) return showToast(`超出额度（剩余 ${fmtMoney(Math.max(0, maxLimit - curDebt))}）`, 'error');
    const annualRate = type === 'family' ? 0.015 : (type === 'business' ? 0.058 : 0.088);
    const quarters = type === 'business' ? 16 : 12;
    const qPay = roundInt(amount * (1 + annualRate * (quarters / 4) * 0.6) / quarters);
    const names = { consumer: '银行信用消费贷', business: '小微企业经营贷', family: '亲友周转借款' };
    state.finance.cash += amount;
    state.finance.loans.push({ id: uid(), name: names[type], type, principal: amount, remaining: amount, annualRate, quarterlyPayment: qPay, quartersLeft: quarters, totalQuarters: quarters });
    if (type === 'family') state.parents.relation = clamp(state.parents.relation - 4, 0, 100);
    addLog(state, '借贷', `申请${names[type]} ${fmtMoney(amount)}`, `年化 ${(annualRate * 100).toFixed(1)}%，分 ${quarters} 季偿还。`);
    showToast(`借款 ${fmtMoney(amount)} 已到账！`, 'success'); autoSave(state); render();
  }
  function repayLoanFull(loanId) {
    const idx = state.finance.loans.findIndex(l => l.id === loanId);
    if (idx < 0) return;
    const loan = state.finance.loans[idx];
    if (state.finance.cash < loan.remaining) return showToast('现金不足以一次性结清', 'error');
    state.finance.cash -= loan.remaining; state.creditScore = clamp(state.creditScore + 10, 300, 850);
    state.finance.loans.splice(idx, 1);
    showToast(`已结清「${loan.name}」，信用分提升！`, 'success'); autoSave(state); render();
  }
  function tradeFund(fundId, action, pct) {
    if (action === 'buy' && state.age < 16) return showToast('需满16岁才可开通基金账户申购基金（未满16岁可先存银行）', 'warning');
    const beforeSnap = captureMetricsSnapshot(state);
    const f = state.finance.funds.find(x => x.id === fundId);
    if (!f) return;
    if (action === 'buy') {
      const budget = roundInt(state.finance.cash * pct);
      if (budget < 500) return showToast('现金不足（最低¥500起投）', 'error');
      const addShares = budget / f.nav;
      f.avgCost = (f.shares * f.avgCost + budget) / (f.shares + addShares);
      f.shares += addShares; state.finance.cash -= budget;
      showToast(`申购 ${f.name} ${fmtMoney(budget)}`, 'success');
    } else {
      if (f.shares <= 0.001) return showToast('当前无持仓', 'warning');
      const sellShares = pct >= 0.99 ? f.shares : f.shares * pct;
      const proceeds = roundInt(sellShares * f.nav);
      const profit = roundInt(sellShares * (f.nav - f.avgCost));
      f.shares = Math.max(0, f.shares - sellShares); if (f.shares < 0.001) f.shares = 0;
      state.finance.cash += proceeds; state.finance.realizedInvestProfit += profit;
      showToast(`赎回 ${f.name} 到账 ${fmtMoney(proceeds)}`, profit >= 0 ? 'success' : 'warning');
    }
    recordInstantDelta(state, beforeSnap, `${action === 'buy' ? '申购' : '赎回'}·${f.name}`);
    checkAchievements(state); autoSave(state); render();
  }
  function getSourceReliability(source = '') {
    if (/宏观|监管|财报|公告|统计|海关|交易所|业绩|央行|官方|政策|发改/.test(source)) {
      return { tier: '公开数据可核', freeMod: 0.03, proMod: 0.05 };
    }
    if (/匿名|小道|自媒体|爆料|贴吧|微信|传闻|网传|ST|小作文/.test(source)) {
      return { tier: '匿名小道黑箱', freeMod: -0.05, proMod: -0.06 };
    }
    return { tier: '行业渠道消息', freeMod: -0.01, proMod: 0.0 };
  }

  function calcIntelAssessProfile(s, item, mode) {
    const srcRel = getSourceReliability(`${item.source || ''} ${item.headline || ''}`);
    const reasons = [];

    if (mode === 'pro') {
      // 现实买方/卖方机构尽调真实综合把握度：38% ~ 56%（A股机构研报同样频繁翻车，且匿名黑箱消息机构也难核实）
      let acc = 0.45 + srcRel.proMod;
      reasons.push(`信源:${srcRel.tier}`);
      if (s.stats.eq >= 75) { acc += 0.02; reasons.push('高端人脉通道'); }
      if (hasItem(s, 'mba')) { acc += 0.02; reasons.push('商学院投研圈'); }
      if (hasTalent(s, 'stock_sense')) { acc += 0.015; reasons.push('盘感复核'); }
      const variance = rand(-0.04, 0.04);
      acc = clamp(acc + variance, 0.38, 0.56);
      return { acc, confPct: roundInt(acc * 100), srcTier: srcRel.tier, reasonText: reasons.join(' · ') };
    }

    // 散户自行研判：现实散户存在严重信息不对称，综合把握度仅 22% ~ 42%！
    let acc = 0.27 + srcRel.freeMod;
    reasons.push('散户信息劣势');
    if (s.age < 18) {
      reasons.push('未成年缺乏阅历');
    } else if (s.age < 26) {
      acc += 0.015; reasons.push('初入市场+1.5%');
    } else {
      acc += 0.03; reasons.push('社会阅历+3%');
    }

    const isFinMajor = s.education && /金融|经济|经管|商|会计|管理/.test(s.education.major || '');
    if (isFinMajor || hasItem(s, 'mba')) {
      acc += 0.03; reasons.push(hasItem(s, 'mba') ? 'MBA投研训练+3%' : '金融专业背景+3%');
    } else if (s.education && s.education.degreeRank >= 5) {
      acc += 0.01; reasons.push('通识阅读+1%');
    } else {
      reasons.push('非金融科班');
    }

    const mDays = (s.finance && s.finance.marketDay) || 1;
    if (mDays >= 30 || (s.finance && s.finance.realizedInvestProfit >= 50000)) {
      acc += 0.025; reasons.push('老股民经验+2.5%');
    } else if (mDays >= 10) {
      acc += 0.01; reasons.push('浅层看盘+1%');
    } else {
      reasons.push('新手易被情绪牵着走');
    }

    if (hasTalent(s, 'stock_sense')) { acc += 0.02; reasons.push('盘感+2%'); }
    // 智力对股市短线消息真伪几乎没有决定作用
    acc += clamp((s.stats.intellect - 50) * 0.0002, -0.01, 0.01);
    reasons.push(`信源:${srcRel.tier}`);

    acc = clamp(acc + rand(-0.025, 0.025), 0.22, 0.42);
    return { acc, confPct: roundInt(acc * 100), srcTier: srcRel.tier, reasonText: reasons.join(' · ') };
  }

  function verifyIntel(intelId, mode = 'free') {
    ensureV22State(state);
    const item = state.finance.marketIntel.find(x => x.id === intelId);
    if (!item) return;

    if (mode === 'pro') {
      if (item.status === 'verified_pro') return showToast('已购买该条消息的机构尽调研报', 'primary');
      const fee = getProVerifyFee(state);
      if (state.finance.cash < fee) return showToast(`付费机构尽调需 ${fmtMoney(fee)}（现金不足）`, 'error');
      const beforeSnap = captureMetricsSnapshot(state);
      const ledger = ensureYearLedger(state);
      state.finance.cash -= fee;
      ledger.choiceCashOut = (ledger.choiceCashOut || 0) + fee;
      item.status = 'verified_pro';
      recordInstantDelta(state, beforeSnap, '机构尽调研报');

      const prof = calcIntelAssessProfile(state, item, 'pro');
      item.confidence = prof.confPct;
      item.assessBasis = prof.reasonText;

      // 机构口径严重分歧时直接给不出明确结论（防止玩家反买套利，也更贴合现实）
      const inconclusiveChance = prof.confPct <= 45 ? 0.22 : 0.08;
      if (Math.random() < inconclusiveChance) {
        item.guessedTruth = null;
        item.verifyNote = `📋 机构尽调（花${fmtMoneyShort(fee)} · 把握度 ${prof.confPct}%｜${prof.reasonText}）：多家受访渠道与研究员口径完全打架，机构内部未达成一致结论，建议控制仓位谨防双向收割。`;
        showToast(`📋 已付 ${fmtMoney(fee)} 获取研报（机构分歧严重，暂无定论）`, 'warning');
      } else {
        // 有方向结论时采用无反向套利概率模型（55%~68%事实命中 + 盘面见光死/游资乱炒 => 实战把握 38%~56%）
        const dirAcc = clamp(0.55 + (prof.acc - 0.38) * 0.72, 0.55, 0.68);
        const guessed = (Math.random() < dirAcc) ? item.isTrue : !item.isTrue;
        item.guessedTruth = guessed;

        const splitNote = prof.confPct <= 46
          ? '受访渠道口径存在较大分歧，仅勉强倾向：'
          : '结合草根访谈与历史案例交叉比对，初步倾向：';

        if (guessed) {
          const bullPool = [
            '该利好具备一定落地线索，但短线资金提前潜伏时极易「利好见光死」。',
            '上游排产与渠道反馈偏积极，但机构看走眼或大盘拖累的情况比比皆是。',
            '基本面逻辑暂时说得通，但资金是否买账仍存在过半不确定性。'
          ];
          const bearPool = [
            '经访谈该利空压力并非空穴来风，但股价若提前大跌也可能「利空出尽反涨」。',
            '负面线索获得部分侧面印证，建议控仓，同时谨防主力借恐慌洗盘。',
            '风险敞口客观存在，不过机构判断在A股同样经常翻车。'
          ];
          item.verifyNote = `📋 机构尽调（花${fmtMoneyShort(fee)} · 把握度 ${prof.confPct}%｜${prof.reasonText}）：${splitNote}${pick(item.dir === 'bull' ? bullPool : bearPool)}`;
        } else {
          const fakeBullPool = [
            '交叉核查发现多处数据前后矛盾，疑似主力写小作文诱多；但游资上头时也可能照炒。',
            '公司与上下游均未证实该传闻，偏向借题炒作，但短线博弈难测切忌重仓做反。',
            '调研未找到实质订单支撑，疑似假利好派发筹码，仍须提防资金将错就错。'
          ];
          const fakeBearPool = [
            '未发现核心经营面骤然恶化，疑似恶意传闻砸盘吸筹；但踩踏行情接飞刀风险极高。',
            '多方核实更像夸大其词的恐慌小作文，不过市场情绪惯性续跌的情况并不少见。',
            '传闻缺乏实锤依据，机构偏向认为属于假利空，但仍存在不小误判可能。'
          ];
          item.verifyNote = `📋 机构尽调（花${fmtMoneyShort(fee)} · 把握度 ${prof.confPct}%｜${prof.reasonText}）：${splitNote}${pick(item.dir === 'bull' ? fakeBullPool : fakeBearPool)}`;
        }
        showToast(`📋 已支付 ${fmtMoney(fee)} 获取机构研报（把握度 ${prof.confPct}%，仍存较高误判风险）`, 'primary');
      }
    } else {
      if (item.status !== 'unverified') return showToast('已完成散户自判；付费机构尽调同样非高把握，投资需谨慎', 'primary');
      const prof = calcIntelAssessProfile(state, item, 'free');
      item.status = 'checked_free';
      item.confidence = prof.confPct;
      item.assessBasis = prof.reasonText;

      // 散户信息盲区：约 28%~36% 概率直接「真假难辨」，其余仅微弱直觉（不可靠反向猜套利）
      const fogChance = clamp(0.36 - (prof.confPct - 22) * 0.004, 0.26, 0.38);
      if (Math.random() < fogChance) {
        item.guessedTruth = null;
        item.verifyNote = `🧠 散户自判（把握度仅 ${prof.confPct}%｜依据：${prof.reasonText}）：翻完股吧、研报摘要和公告依旧真假难辨！散户根本拿不到核心一手信息，盲目梭哈纯属赌博。`;
      } else {
        const dirAcc = clamp(0.50 + (prof.acc - 0.22) * 0.35, 0.50, 0.57);
        const guessed = (Math.random() < dirAcc) ? item.isTrue : !item.isTrue;
        item.guessedTruth = guessed;
        item.verifyNote = guessed
          ? `🧠 散户自判（把握度仅 ${prof.confPct}%｜依据：${prof.reasonText}）：刷完讨论区凭感觉偏真，但散户永远是最后知道真相的人，极易接盘站岗！`
          : `🧠 散户自判（把握度仅 ${prof.confPct}%｜依据：${prof.reasonText}）：总觉得像主力发小作文割韭菜，但个人盲猜失误率极高，切勿轻信直觉！`;
      }
      showToast(`🧠 散户自判完成（把握度仅 ${prof.confPct}%，信息劣势极大）`, 'warning');
    }
    autoSave(state); render();
  }

  function pulseMarketDay() {
    if (!state || state.phase !== 'playing') return;
    ensureV22State(state);
    if (state.finance.dailyPulseUsed >= 5) {
      return showToast('本季度 5 个波段交易日已用完，请回「本季」推进下季度刷新！', 'warning');
    }
    const ledger = ensureYearLedger(state);
    const beforeSnap = captureMetricsSnapshot(state);
    const fBefore = getFundValue(state), sBefore = getStockValue(state);
    state.finance.dailyPulseUsed += 1;
    const res = stepMarketSession(state, true);
    ledger.fundFloat = (ledger.fundFloat || 0) + roundInt(getFundValue(state) - fBefore);
    ledger.stockFloat = (ledger.stockFloat || 0) + roundInt(getStockValue(state) - sBefore);
    recordInstantDelta(state, beforeSnap, `第${state.finance.marketDay}交易日盘面`);
    checkAchievements(state);
    autoSave(state);
    const dirTxt = res.idxRet >= 0 ? `涨 +${(res.idxRet * 100).toFixed(2)}%` : `跌 ${(res.idxRet * 100).toFixed(2)}%`;
    showToast(`📅 第 ${state.finance.marketDay} 交易日开盘！大盘${dirTxt}，${res.settledCount}条昨日情报已兑现，新快讯已送达！`, res.idxRet >= 0 ? 'success' : 'warning');
    render();
  }

  function tradeStock(stockId, action, pct) {
    if (action === 'buy' && state.age < 16) return showToast('需满16岁才可开通证券账户买入股票', 'warning');
    const beforeSnap = captureMetricsSnapshot(state);
    const st = state.finance.stocks.find(x => x.id === stockId);
    if (!st) return;
    if (action === 'buy') {
      const budget = pct >= 0.99 ? state.finance.cash : roundInt(state.finance.cash * pct);
      const buyShares = Math.floor(budget / st.price);
      if (buyShares < 1) return showToast('现金不足买入1股', 'error');
      const cost = roundInt(buyShares * st.price);
      st.avgCost = (st.shares * st.avgCost + cost) / (st.shares + buyShares);
      st.shares += buyShares; state.finance.cash -= cost;
      showToast(`买入 ${st.name} ${buyShares}股（${fmtMoney(cost)}）`, 'success');
    } else {
      if (st.shares <= 0) return showToast('当前无持仓', 'warning');
      const sellShares = pct >= 0.99 ? st.shares : Math.max(1, Math.floor(st.shares * pct));
      const proceeds = roundInt(sellShares * st.price);
      const profit = roundInt(sellShares * (st.price - st.avgCost));
      st.shares -= sellShares; state.finance.cash += proceeds; state.finance.realizedInvestProfit += profit;
      showToast(`卖出 ${st.name} ${sellShares}股 落袋 ${fmtMoney(proceeds)}`, profit >= 0 ? 'success' : 'warning');
    }
    recordInstantDelta(state, beforeSnap, `${action === 'buy' ? '买入' : '卖出'}·${st.name}`);
    checkAchievements(state); autoSave(state); render();
  }
  function buyEntity(templateId) {
    if (state.age < 18) return showToast('需满18岁投资实体业', 'warning');
    const tpl = ENTITY_CATALOG.find(e => e.id === templateId);
    if (!tpl || state.finance.cash < tpl.cost) return showToast('现金不足', 'error');
    state.finance.cash -= tpl.cost;
    state.finance.entities.push({ id: uid(), templateId: tpl.id, cat: tpl.cat, name: tpl.name, investCost: tpl.cost, marketValue: roundInt(tpl.cost * 0.95), quarterlyRevenue: tpl.qRev, quarterlyCost: tpl.qCost, level: 1, strategy: 'balanced', quartersOwned: 0, lastProfit: 0 });
    addLog(state, '实体投资', `投资开业「${tpl.name}」`, `投入 ${fmtMoney(tpl.cost)}，每季自动核算净利。`);
    showToast(`恭喜开业：${tpl.name}！`, 'success'); checkAchievements(state); autoSave(state); render();
  }
  function setEntityStrategy(entId, strategy) {
    const ent = state.finance.entities.find(e => e.id === entId);
    if (!ent) return;
    ent.strategy = strategy;
    const names = { low_margin: '薄利走量（抗周期稳流水）', balanced: '稳健口碑（均衡经营）', premium: '高端提价（牛市暴利）' };
    showToast(`${ent.name} 已切换策略：${names[strategy] || strategy}`, 'success');
    autoSave(state); render();
  }
  function upgradeEntity(entId) {
    const ent = state.finance.entities.find(e => e.id === entId);
    if (!ent || ent.level >= 5) return;
    const cost = roundInt(ent.investCost * 0.65);
    if (state.finance.cash < cost) return showToast(`扩店升级需 ${fmtMoney(cost)}`, 'error');
    state.finance.cash -= cost; ent.level += 1;
    ent.quarterlyRevenue = roundInt(ent.quarterlyRevenue * 1.48); ent.quarterlyCost = roundInt(ent.quarterlyCost * 1.25); ent.marketValue = roundInt(ent.marketValue + cost * 1.1);
    showToast(`${ent.name} 升至 Lv.${ent.level}！`, 'success'); autoSave(state); render();
  }
  function sellEntity(entId) {
    const idx = state.finance.entities.findIndex(e => e.id === entId);
    if (idx < 0) return;
    const ent = state.finance.entities[idx]; state.finance.cash += ent.marketValue; state.finance.entities.splice(idx, 1);
    showToast(`转让回款 ${fmtMoney(ent.marketValue)}`, 'success'); autoSave(state); render();
  }
  function canLaunchStartupCheck(s, tpl) {
    const minAge = tpl.minAge || 18;
    if (s.age < minAge) return { ok: false, reason: `需满${minAge}岁方可启动` };
    if (s.finance.ventures.length >= 3) return { ok: false, reason: '最多同时掌舵3家创业公司' };
    // 工作与创业互斥：在职上班不能正式创业（除非辞职或被裁），但硕博可边学边创，草根摆摊/小生意允许兼职
    const isGrassroots = tpl.cat === 'grassroots';
    const isGradOrPhd = ['grad', 'phd'].includes(s.stage);
    const hasFullJob = s.career && s.career.hasJob && !s.career.isRetired && s.career.trackId !== 'freelance';
    if (!isGrassroots && hasFullJob) {
      return { ok: false, reason: '在职工作不能同时注册创业，请先「辞职创业」' };
    }
    if (!isGrassroots && ['primary', 'middle', 'high', 'university'].includes(s.stage) && !isGradOrPhd) {
      return { ok: false, reason: '本科毕业前仅可兼职摆摊/小生意（硕博可边学边创）' };
    }
    if (s.stats.intellect < tpl.minInt || s.stats.eq < tpl.minEq) {
      return { ok: false, reason: `需智力≥${tpl.minInt}且情商≥${tpl.minEq}` };
    }
    if (s.finance.cash < tpl.cost) {
      return { ok: false, reason: `启动资金不足（需 ${fmtMoney(tpl.cost)}）` };
    }
    return { ok: true, reason: '' };
  }

  function resignJob() {
    if (!state || !state.career || !state.career.hasJob) return;
    const oldTitle = state.career.title;
    state.career.hasJob = false;
    state.career.trackId = 'freelance';
    state.career.title = '自由职业 / 待业创业';
    state.career.quarterlySalary = 0;
    state.stats.mood = clamp(state.stats.mood + 2, 0, STAT_CAPS.mood);
    addLog(state, '职场辞职', `辞去「${oldTitle}」`, '告别固定薪资，获得自由时间准备创业或换赛道！');
    showToast(`已辞去「${oldTitle}」，现在可自由创业！`, 'warning');
    autoSave(state);
    render();
  }

  function launchStartup(templateId) {
    const tpl = STARTUP_CATALOG.find(v => v.id === templateId);
    if (!tpl) return;
    const chk = canLaunchStartupCheck(state, tpl);
    if (!chk.ok) return showToast(chk.reason, 'warning');
    state.finance.cash -= tpl.cost;
    const coName = `${pick(['星火', '麒麟', '极光', '远景', '青云', '盛世', '深蓝', '未来', '凌霄', '辰星'])}${tpl.name.slice(0, 4)}`;
    state.finance.ventures.push({
      id: uid(), templateId: tpl.id, cat: tpl.cat, name: coName, industry: tpl.industry,
      initCost: tpl.cost, valuation: roundInt(tpl.cost * 1.15), growthCap: tpl.growthCap,
      equity: 100, stage: 0, quarterlyProfit: Math.min(tpl.baseProfit, roundInt(tpl.cost * 0.08)),
      lastProfit: 0, quartersActive: 0, fundedRound: 0, marketingBoost: 0, isIPO: false,
      actionUsedQ: -1, ageQuarters: 0
    });
    if (tpl.cat !== 'grassroots' && state.career) {
      state.career.trackId = 'freelance';
      state.career.title = `创业者·${coName}`;
      state.career.hasJob = false;
      state.career.quarterlySalary = 0;
    }
    addLog(state, '创业启航', `创办「${coName}」（${tpl.industry}）`, `投入 ${fmtMoney(tpl.cost)}，100%持股启航！创业有成有败，请量力经营。`);
    showToast(`🚀 「${coName}」挂牌成立！`, 'success'); autoSave(state); render();
  }

  function getVentureActionProb(s, v, act) {
    const baseEq = (s.stats.eq || 40) / 100;
    const baseInt = (s.stats.intellect || 40) / 100;
    const relObj = s.relations && s.relations.biz_partner && s.relations.biz_partner.unlocked ? s.relations.biz_partner.score / 100 : 0.45;
    if (act === 'invest') return clamp(roundInt((0.36 + baseInt * 0.24 + relObj * 0.16) * 100), 28, 76);
    if (act === 'marketing') return clamp(roundInt((0.34 + baseEq * 0.26 + (s.stats.charm || 40) / 400) * 100), 26, 74);
    if (act === 'fundraise') return clamp(roundInt((0.28 + (baseEq + baseInt) * 0.18 + relObj * 0.15 + (hasItem(s, 'mba') ? 0.1 : 0) + Math.min(0.12, (v.marketingBoost || 0) * 0.04)) * 100), 20, 68);
    return 100;
  }

  function ventureAction(vId, act) {
    const idx = state.finance.ventures.findIndex(v => v.id === vId);
    if (idx < 0) return;
    const v = state.finance.ventures[idx];
    const curQKey = state.age * 4 + state.quarter;
    const maxProfitByVal = (val) => Math.max(1500, Math.min(8000000, roundInt(val * 0.09)));

    if (act === 'invest' || act === 'marketing' || act === 'fundraise') {
      if (v.actionUsedQ === curQKey) {
        return showToast('每家公司每季度只能重点操作 1 次（扩产/营销/融资），下季度再来！', 'warning');
      }
    }

    if (act === 'invest') {
      const cost = roundInt(Math.max(15000, Math.min(5000000, v.valuation * 0.18)));
      if (state.finance.cash < cost) return showToast(`研发扩产需 ${fmtMoney(cost)}`, 'error');
      state.finance.cash -= cost;
      v.actionUsedQ = curQKey;
      const prob = getVentureActionProb(state, v, 'invest');
      if (Math.random() * 100 < prob) {
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(1.06, 1.18)));
        const nextProfit = v.quarterlyProfit > 0 ? roundInt(v.quarterlyProfit * rand(1.06, 1.16)) : roundInt(cost * 0.05);
        v.quarterlyProfit = Math.min(maxProfitByVal(v.valuation), nextProfit);
        v.stage = Math.min(3, v.valuation >= 20000000 ? 3 : (v.valuation >= 4000000 ? 2 : (v.valuation >= 800000 ? 1 : v.stage)));
        showToast(`✅ 研发扩产见效(${prob}%)！估值 ${fmtMoneyShort(v.valuation)}`, 'success');
      } else {
        v.valuation = Math.max(roundInt(v.initCost * 0.35), roundInt(v.valuation * rand(0.84, 0.94)));
        v.quarterlyProfit = Math.max(-roundInt(v.valuation * 0.05), roundInt(v.quarterlyProfit * 0.85));
        addLog(state, '创业波动', `「${v.name}」扩产不及预期`, `投入 ${fmtMoney(cost)} 遇市场遇冷，估值回落至 ${fmtMoney(v.valuation)}。`);
        showToast(`⚠️ 扩产遇冷(${prob}%)，估值回落至 ${fmtMoneyShort(v.valuation)}`, 'warning');
      }
    } else if (act === 'marketing') {
      const cost = roundInt(Math.max(8000, Math.min(800000, v.valuation * 0.08)));
      if (state.finance.cash < cost) return showToast(`营销投流需 ${fmtMoney(cost)}`, 'error');
      state.finance.cash -= cost;
      v.actionUsedQ = curQKey;
      const prob = getVentureActionProb(state, v, 'marketing');
      if (Math.random() * 100 < prob) {
        v.marketingBoost = clamp((v.marketingBoost || 0) + 1.0, 0, 3);
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(1.04, 1.12)));
        showToast(`📣 营销破圈成功(${prob}%)！估值升至 ${fmtMoneyShort(v.valuation)}`, 'success');
      } else {
        v.marketingBoost = Math.max(0, (v.marketingBoost || 0) - 0.5);
        showToast(`📉 投流转化不佳(${prob}%)，${fmtMoneyShort(cost)} 广告费打了水漂`, 'warning');
      }
    } else if (act === 'fundraise') {
      if (v.fundedRound >= 3) return showToast('已完成C轮，估值达标后可冲刺IPO！', 'warning');
      v.actionUsedQ = curQKey;
      const prob = getVentureActionProb(state, v, 'fundraise');
      if (Math.random() * 100 < prob) {
        v.fundedRound += 1;
        v.equity = Math.max(20, roundInt(v.equity * 0.80));
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(1.35, 1.85)));
        v.stage = Math.min(3, v.stage + 1);
        const founderLiq = roundInt(Math.min(v.valuation * 0.04, 8000000));
        state.finance.cash += founderLiq;
        addLog(state, '融资捷报', `「${v.name}」融资成功！`, `估值 ${fmtMoney(v.valuation)}，持股 ${v.equity}%，老股套现落袋 ${fmtMoney(founderLiq)}。`);
        showToast(`🎉 融资成功(${prob}%)！估值 ${fmtMoneyShort(v.valuation)}`, 'success');
      } else {
        showToast(`投资人觉得模型不够稳健(${prob}%)，暂未敲定融资！`, 'warning');
      }
    } else if (act === 'ipo') {
      if (v.valuation < 12000000 || v.stage < 2) return showToast('需进入扩张期且估值≥1,200万', 'warning');
      v.isIPO = true; v.stage = 4;
      v.valuation = Math.min(v.growthCap * 1.4, roundInt(v.valuation * rand(1.35, 1.95)));
      const cashOut = roundInt(v.valuation * (v.equity / 100) * 0.25);
      state.finance.cash += cashOut; v.equity = roundInt(v.equity * 0.75);
      unlockAch(state, 'ipo_king');
      addLog(state, '敲钟上市', `🔔「${v.name}」成功IPO上市！`, `市值 ${fmtMoney(v.valuation)}，减持套现 ${fmtMoney(cashOut)}！`);
      showToast(`🔔 IPO上市！套现 ${fmtMoney(cashOut)}`, 'success');
    } else if (act === 'exit') {
      const cashOut = roundInt(v.valuation * (v.equity / 100) * 0.85);
      state.finance.cash += cashOut; state.finance.ventures.splice(idx, 1);
      addLog(state, '并购退出', `出售「${v.name}」套现 ${fmtMoney(cashOut)}`, '功成身退，资金安全落袋！');
      showToast(`出售套现 ${fmtMoney(cashOut)}`, 'success');
    }
    checkAchievements(state); autoSave(state); render();
  }
  function buyHouse(templateId, useMortgage) {
    if (state.age < 18) return showToast('需满18岁购房', 'warning');
    const tpl = HOUSE_CATALOG.find(h => h.id === templateId);
    if (!tpl) return;
    const price = getHousePrice(state, tpl);
    const downPay = useMortgage ? roundInt(price * 0.3) : price;
    if (state.finance.cash < downPay) return showToast(`${useMortgage ? '首付' : '全款'}需 ${fmtMoney(downPay)}`, 'error');
    const beforeSnap = captureMetricsSnapshot(state);
    state.finance.cash -= downPay;
    const houseId = uid(); let loanId = null;
    if (useMortgage) {
      const loanAmt = price - downPay; const qRate = 0.042 / 4; const quarters = 80;
      const qPay = roundInt(loanAmt * (qRate * Math.pow(1 + qRate, quarters)) / (Math.pow(1 + qRate, quarters) - 1));
      loanId = uid();
      state.finance.loans.push({ id: loanId, name: `${tpl.name}房贷`, type: 'mortgage', principal: loanAmt, remaining: loanAmt, annualRate: 0.042, quarterlyPayment: qPay, quartersLeft: quarters, totalQuarters: quarters, collateralHouseId: houseId });
    }
    const hasPrimary = state.assets.houses.some(h => !h.isRented);
    state.assets.houses.push({ id: houseId, templateId: tpl.id, name: tpl.name, purchasePrice: price, currentValue: price, rentRate: tpl.rentRate, schoolBonus: tpl.schoolBonus, moodBonus: tpl.moodBonus, charmBonus: tpl.charmBonus, isRented: hasPrimary, mortgageLoanId: loanId });
    state.stats.mood = clamp(state.stats.mood + tpl.moodBonus, 0, 100);
    state.stats.charm = clamp(state.stats.charm + Math.round(tpl.charmBonus * 0.4), 0, 100);
    recordInstantDelta(state, beforeSnap, `购入·${tpl.name}`);
    addLog(state, '置业买房', `购入「${tpl.name}」（${fmtMoney(price)}）`, useMortgage ? `首付 ${fmtMoney(downPay)} + 20年低息按揭！` : '全款豪气拿下！');
    showToast(`🏠 喜提新房：${tpl.name}！`, 'success'); checkAchievements(state); autoSave(state); render();
  }
  function toggleHouseRent(houseId) {
    const h = state.assets.houses.find(x => x.id === houseId);
    if (!h) return;
    h.isRented = !h.isRented;
    showToast(`${h.name} 已切换为「${h.isRented ? '出租收租' : '自住'}」`, 'success'); autoSave(state); render();
  }
  function sellHouse(houseId) {
    const idx = state.assets.houses.findIndex(x => x.id === houseId);
    if (idx < 0) return;
    const beforeSnap = captureMetricsSnapshot(state);
    const h = state.assets.houses[idx]; let debtClear = 0;
    if (h.mortgageLoanId) {
      const lIdx = state.finance.loans.findIndex(l => l.id === h.mortgageLoanId);
      if (lIdx >= 0) { debtClear = state.finance.loans[lIdx].remaining; state.finance.loans.splice(lIdx, 1); }
    }
    const net = h.currentValue - debtClear; state.finance.cash += net; state.assets.houses.splice(idx, 1);
    recordInstantDelta(state, beforeSnap, `售出·${h.name}`);
    addLog(state, '房产出售', `售出「${h.name}」`, `结清按揭后净到手 ${fmtMoney(net)}。`);
    showToast(`售房净到手 ${fmtMoney(net)}`, 'success'); autoSave(state); render();
  }
  function buyCar(templateId) {
    if (state.age < 18) return showToast('需满18岁购车', 'warning');
    const tpl = CAR_CATALOG.find(c => c.id === templateId);
    if (!tpl || state.finance.cash < tpl.price) return showToast('现金不足', 'error');
    const beforeSnap = captureMetricsSnapshot(state);
    state.finance.cash -= tpl.price;
    state.assets.cars.push({ id: uid(), templateId: tpl.id, name: tpl.name, purchasePrice: tpl.price, currentValue: roundInt(tpl.price * 0.92), quarterlyUpkeep: tpl.upkeep, charmBonus: tpl.charm, eqBonus: tpl.eq, moodBonus: tpl.mood });
    state.stats.charm = clamp(state.stats.charm + tpl.charm, 0, 100); state.stats.eq = clamp(state.stats.eq + tpl.eq, 0, 100); state.stats.mood = clamp(state.stats.mood + tpl.mood, 0, 100);
    recordInstantDelta(state, beforeSnap, `提车·${tpl.name}`);
    addLog(state, '喜提爱车', `全款提车「${tpl.name}」`, `花费 ${fmtMoney(tpl.price)}，排面与出行幸福感拉满！`);
    showToast(`🚗 恭喜提车：${tpl.name}！`, 'success'); checkAchievements(state); autoSave(state); render();
  }
  function sellCar(carId) {
    const idx = state.assets.cars.findIndex(c => c.id === carId);
    if (idx < 0) return;
    const beforeSnap = captureMetricsSnapshot(state);
    const c = state.assets.cars[idx]; state.finance.cash += c.currentValue; state.assets.cars.splice(idx, 1);
    recordInstantDelta(state, beforeSnap, `卖车·${c.name}`);
    addLog(state, '车产大事', `二手出售「${c.name}」`, `回款 ${fmtMoney(c.currentValue)}。`);
    showToast(`二手卖出回款 ${fmtMoney(c.currentValue)}`, 'success'); autoSave(state); render();
  }
  function buyLifestyleItem(itemId) {
    const item = LIFESTYLE_ITEMS.find(x => x.id === itemId);
    if (!item) return;
    if (!item.repeatable && hasItem(state, itemId)) return showToast('已拥有该项目', 'warning');
    if (state.finance.cash < item.price) return showToast(`需 ${fmtMoney(item.price)}`, 'error');
    const beforeSnap = captureMetricsSnapshot(state);
    const ledger = ensureYearLedger(state);
    state.finance.cash -= item.price; item.apply(state);
    ledger.livingExpense = (ledger.livingExpense || 0) + item.price;
    if (!item.repeatable) state.assets.purchasedItems.push(itemId);
    recordInstantDelta(state, beforeSnap, `消费·${item.name}`);
    addLog(state, '品质生活', `消费「${item.name}」（${fmtMoney(item.price)}）`, item.desc);
    showToast(`✨ 完成：${item.name}`, 'success'); checkAchievements(state); autoSave(state); render();
  }

  // -------------------- v3.0 日常休闲消费引擎 --------------------
  function doDailyActivity(actId) {
    ensureV22State(state);
    const act = DAILY_ACTIVITIES.find(x => x.id === actId);
    if (!act) return;
    if (state.age < act.minAge) return showToast(`需满 ${act.minAge} 岁体验「${act.name}」`, 'warning');
    if (state.daily.energy < act.energy) return showToast(`本季休闲精力不足（剩余 ${state.daily.energy}/${state.daily.maxEnergy}），下季自动回满！`, 'warning');
    const cookDiscount = act.cat === 'cooking' ? Math.max(0.65, 1 - (state.daily.cookingLv || 0) * 0.04) : 1;
    const finalPrice = roundInt(act.price * cookDiscount);
    if (state.finance.cash < finalPrice) return showToast(`现金不足，需 ${fmtMoney(finalPrice)}`, 'error');

    const beforeSnap = captureMetricsSnapshot(state);
    const ledger = ensureYearLedger(state);
    state.finance.cash -= finalPrice;
    if (finalPrice > 0) ledger.livingExpense = (ledger.livingExpense || 0) + finalPrice;
    state.daily.energy -= act.energy;
    state.daily.totalCount = (state.daily.totalCount || 0) + 1;
    state.daily.counts[act.cat] = (state.daily.counts[act.cat] || 0) + 1;
    if (act.cat === 'fitness' || act.cat === 'outdoor') state.daily.workoutTotal = (state.daily.workoutTotal || 0) + 1;
    if (act.cat === 'cooking') state.daily.cookingLv = (state.daily.cookingLv || 0) + 1;
    if (act.special === 'travel_world') state.flags.travelCount = (state.flags.travelCount || 0) + 1;

    const fx = act.fx || {};
    const statChanges = {};
    for (const k of ['health', 'intellect', 'eq', 'charm', 'mood']) {
      if (fx[k]) statChanges[k] = fx[k];
    }
    if (act.cat === 'cooking' && state.daily.cookingLv >= 4) {
      statChanges.mood = (statChanges.mood || 0) + 2;
      statChanges.health = (statChanges.health || 0) + 1;
    }
    // v4.0/v4.1 日常活动联动精力、当前状态(含持续时间)、金钱与思想收获
    if (['fitness', 'outdoor', 'travel', 'cooking'].includes(act.cat)) {
      statChanges.energy = (statChanges.energy || 0) + (act.cat === 'travel' ? 12 : 7);
      state.flags.recentActionMode = 'relax';
      state.flags.recentActionRemain = 2;
    } else if (['movie', 'gaming', 'amusement', 'fishing', 'shopping', 'park', 'party'].includes(act.cat)) {
      statChanges.energy = (statChanges.energy || 0) + 6;
      state.flags.recentActionMode = 'entertain';
      state.flags.recentActionRemain = 2;
    } else if (act.cat === 'study') {
      statChanges.energy = (statChanges.energy || 0) - 4;
      state.flags.recentActionMode = (state.stage === 'grad' || state.stage === 'phd') ? 'research' : 'exam';
      state.flags.recentActionRemain = 2;
    }
    const extraNotes = [];
    if (act.cashGain && act.cashGain > 0) {
      state.finance.cash += act.cashGain;
      if (act.id === 'juv_chore' && state.origin && (state.origin.familyAssets || 0) > 0) {
        state.origin.familyAssets = Math.max(0, state.origin.familyAssets - act.cashGain);
      }
      extraNotes.push(`赚取+${fmtMoneyShort(act.cashGain)}`);
    }
    if (act.thought) extraNotes.push(`思想：${act.thought}`);
    const statTxt = applyStatDelta(state, statChanges);
    const bodyFx = { ...fx };
    if (act.cat === 'fitness' || act.cat === 'outdoor') bodyFx.exercise = (bodyFx.exercise || 0) + (act.cat === 'fitness' ? 12 : 10);
    else if (act.cat === 'cooking') bodyFx.diet = (bodyFx.diet || 0) + 12;
    else if (act.cat === 'travel' || act.cat === 'park' || act.cat === 'fishing') { bodyFx.exercise = (bodyFx.exercise || 0) + 4; bodyFx.diet = (bodyFx.diet || 0) + 3; }
    else if (act.cat === 'party' || act.cat === 'gaming') { bodyFx.diet = (bodyFx.diet || 0) - 4; bodyFx.exercise = (bodyFx.exercise || 0) - 2; }
    const bodyTxt = adjustBody(state, bodyFx);
    recomputeDynamicLooks(state);
    if (['movie', 'gaming', 'amusement', 'fishing'].includes(act.cat)) {
      const bt = adjustRelation(state, 'bestie', 2, `一起${act.name}玩得很开心`);
      const ft = adjustRelation(state, 'friends', 2, `相约${act.name}增进感情`);
      if (bt) extraNotes.push(bt);
      if (ft) extraNotes.push(ft);
    } else if (act.cat === 'cooking' || act.cat === 'travel') {
      const it = adjustRelation(state, 'inlaws', 2, `家庭${act.name}其乐融融`);
      if (it) extraNotes.push(it);
    }
    syncRelations(state);
    computeLifeStatus(state);
    if (fx.studyEffort && state.education) {
      state.education.studyEffort = clamp(state.education.studyEffort + fx.studyEffort, 0, 100);
      extraNotes.push(`学习力+${fx.studyEffort}`);
    }
    if (fx.partnerAff && state.romance.partner) {
      state.romance.partner.affection = clamp(state.romance.partner.affection + fx.partnerAff, 0, 100);
      extraNotes.push(`伴侣感情+${fx.partnerAff}`);
    }
    if (fx.childBond && state.children.length > 0) {
      for (const c of state.children) {
        c.bond = clamp(c.bond + fx.childBond, 0, 100);
        c.happiness = clamp(c.happiness + Math.round(fx.childBond * 0.7), 0, 100);
      }
      extraNotes.push(`亲子亲密+${fx.childBond}`);
    }
    if (fx.parentRel && (state.parents.fatherAlive || state.parents.motherAlive)) {
      state.parents.relation = clamp(state.parents.relation + fx.parentRel, 0, 100);
      extraNotes.push(`父母亲密+${fx.parentRel}`);
    }

    // 专属随机生活彩蛋与小奇遇
    let surprise = '';
    const r = Math.random();
    if (act.special === 'fishing_wild' || act.special === 'fishing_sea') {
      const bigProb = act.special === 'fishing_sea' ? 0.16 : 0.11;
      if (r < bigProb) {
        const gain = act.special === 'fishing_sea' ? roundInt(rand(9500, 28000)) : roundInt(rand(2200, 7500));
        state.finance.cash += gain;
        state.daily.fishingBigCatch = (state.daily.fishingBigCatch || 0) + 1;
        state.stats.mood = clamp(state.stats.mood + 8, 0, 100);
        surprise = act.special === 'fishing_sea'
          ? `🐟 惊天爆护！你搏斗半小时拉上一条极品深海蓝鳍大鱼，码头当场拍出 ${fmtMoney(gain)}！`
          : `🐟 绝地爆护！你溜了四十分钟拉上一条 38 斤野生巨青，全水库钓友围观拍照，卖鱼进账 ${fmtMoney(gain)}！`;
        addLog(state, '意外奇遇', `钓鱼爆护传奇巨物 +${fmtMoneyShort(gain)}`, surprise);
      } else if (r < bigProb + 0.18) {
        surprise = '🤡 经典“空军”！守了四个小时连小杂鱼都没咬钩，回程顺路在菜市场买了条草鱼假装有收获，反而把自己逗笑了！';
      }
    } else if (act.cat === 'fitness' || act.id === 'out_climb') {
      if (act.id === 'out_climb' && r < 0.20) {
        const fee = roundInt(rand(5500, 14000));
        state.finance.cash += fee;
        surprise = `📸 绝美出片！你在山顶拍到的日照金山视频爆火破百万点赞，户外品牌打来 ${fmtMoney(fee)} 授权费！`;
      } else if (r < 0.16) {
        adjustBody(state, { looks: 2 });
        if (state.age >= 18 && state.romance.status === 'single') {
          state.romance.candidates = generateCandidates(state, 'mixed');
          surprise = '💪 健身房状态在线！结识了几位自律又高颜值的运动搭子，已为你刷新「伴侣」广场缘分！';
        } else {
          state.stats.charm = clamp(state.stats.charm + 2, 0, 100);
          surprise = '💪 体态线条惊艳蜕变！镜子里肩宽腰细精气神拉满，颜值与魅力双双进阶！';
        }
      }
    } else if (act.special === 'gaming' && r < 0.14) {
      const earn = roundInt(rand(1600, 6800));
      state.finance.cash += earn;
      surprise = `🏆 操作封神！你打进全区巅峰赛并顺手发了篇硬核攻略，平台分成+带飞赚到 ${fmtMoney(earn)}！`;
    } else if ((act.special === 'travel' || act.special === 'travel_world') && r < 0.18) {
      const earn = act.special === 'travel_world' ? roundInt(rand(12000, 32000)) : roundInt(rand(2800, 9500));
      state.finance.cash += earn;
      surprise = `✈️ 旅途大片出圈！你拍的宝藏攻略小红书/B站大爆，文旅合作直接进账 ${fmtMoney(earn)}！`;
    } else if ((act.special === 'study' || act.special === 'study_pro') && r < 0.18) {
      state.stats.intellect = clamp(state.stats.intellect + 3, 0, 100);
      if (state.career.hasJob && !state.career.isRetired) state.career.performance = clamp(state.career.performance + 6, 0, 100);
      surprise = '💡 醍醐灌顶！书里一套方法论直接打通任督二脉，智力额外+3，工作/学习效率飙升！';
    } else if (act.special === 'party' && r < 0.18) {
      state.stats.eq = clamp(state.stats.eq + 3, 0, 100);
      if (state.age >= 18 && state.romance.status === 'single') {
        state.romance.candidates = generateCandidates(state, 'mixed');
        surprise = '✨ 全场气氛担当！你在聚会里结识了多位新朋友，顺手刷新了一批「伴侣」缘分！';
      } else {
        surprise = '✨ 社交破冰神局！席间和一位行业前辈相谈甚欢，情商额外+3！';
      }
    }

    const summaryParts = [statTxt, bodyTxt, ...extraNotes].filter(Boolean).join(' · ');
    state.daily.lastNote = `${act.icon} ${act.name}（${finalPrice > 0 ? `花${fmtMoney(finalPrice)}` : '免费'}）→ ${summaryParts || '身心愉悦'}${surprise ? `\n${surprise}` : ''}`;
    recordInstantDelta(state, beforeSnap, `日常·${act.name}`);
    addLog(state, '生活日常', `${act.icon} ${act.name}`, surprise || act.desc, summaryParts);
    showToast(surprise ? surprise.slice(0, 38) : `${act.icon} ${act.name}：${summaryParts || '心情大好！'}`, surprise ? 'success' : 'primary');
    checkAchievements(state); autoSave(state); render();
  }

  // -------------------- v3.0 幸运彩票站引擎 --------------------
  function getLotteryLuckMult(s) {
    let m = 1.0;
    if (hasTalent(s, 'lucky_demolition')) m += 0.18;
    if (hasTalent(s, 'old_money_luck')) m += 0.12;
    return m;
  }

  function recordLotteryWin(s, gameName, spent, grossPrize, desc) {
    const lot = s.lottery;
    lot.totalSpent += spent;
    // 现实中国彩票单注单张中奖超过1万元扣缴20%偶然所得税
    const tax = grossPrize > 10000 ? roundInt(grossPrize * 0.2) : 0;
    const netPrize = grossPrize - tax;
    if (netPrize > 0) {
      s.finance.cash += netPrize;
      lot.totalWon += netPrize;
      if (netPrize > lot.bestWin) lot.bestWin = netPrize;
    }
    if (grossPrize >= 1000000) {
      lot.jackpotCount = (lot.jackpotCount || 0) + 1;
      s.flags.wonJackpot = true;
      s.stats.mood = clamp(s.stats.mood + 20, 0, 100);
      addLog(s, '幸运大奖', `🎰 ${gameName}狂中 ${fmtMoney(grossPrize)}！！`,
        `税后实发 ${fmtMoney(netPrize)}（缴偶然所得税 ${fmtMoney(tax)}）！${desc} 人生彻底改写！`, `+${fmtMoneyShort(netPrize)} · 心态+20`);
    } else if (grossPrize >= 10000) {
      s.stats.mood = clamp(s.stats.mood + 10, 0, 100);
      addLog(s, '天降横财', `🎟️ ${gameName}喜中 ${fmtMoney(grossPrize)}！`,
        `税后实发 ${fmtMoney(netPrize)}，手气简直爆棚！`, `+${fmtMoneyShort(netPrize)}`);
    }
    lot.history.unshift({
      age: s.age, quarter: s.quarter, game: gameName, spent, gross: grossPrize, net: netPrize, desc
    });
    if (lot.history.length > 12) lot.history.length = 12;
    return { tax, netPrize };
  }

  function rerollLuckyNums() {
    ensureV22State(state);
    const n = randomLuckyNumbers();
    state.lottery.luckyRed = n.red;
    state.lottery.luckyBlue = n.blue;
    showToast('🎲 已随机机选一组新幸运号码！', 'primary');
    autoSave(state); render();
  }

  function buyScratchCard(cardId, count = 1) {
    ensureV22State(state);
    const card = SCRATCH_CARDS.find(c => c.id === cardId);
    if (!card) return;
    if (state.age < 18 && card.id !== 'sc20') return showToast('未满18岁仅可体验 ¥20 小额趣味刮刮乐哦', 'warning');
    if (state.lottery.quarterlyBets + count > 20) return showToast('理性购彩！每季最多体验 20 次刮刮乐/开奖，下季再战', 'warning');
    const totalCost = card.price * count;
    if (state.finance.cash < totalCost) return showToast(`现金不足，需 ${fmtMoney(totalCost)}`, 'error');

    const beforeSnap = captureMetricsSnapshot(state);
    state.finance.cash -= totalCost;
    state.lottery.quarterlyBets += count;
    const luck = getLotteryLuckMult(state);
    let totalGross = 0, bestLabel = '', hitCount = 0;

    for (let i = 0; i < count; i++) {
      let r = Math.random();
      let acc = 0;
      for (const t of card.tiers) {
        acc += t.p * luck;
        if (r < acc) {
          totalGross += t.prize;
          hitCount += 1;
          if (!bestLabel || t.prize >= 1000) bestLabel = t.label;
          break;
        }
      }
    }

    const msg = totalGross > 0
      ? (bestLabel || `喜中 ${fmtMoney(totalGross)}`)
      : (count > 1 ? `${count}张全军覆没，感谢为公益事业做贡献！` : '刮开“谢谢惠顾”，下张一定出奇迹！');
    const { tax, netPrize } = recordLotteryWin(state, `刮刮乐·${card.name}${count > 1 ? `×${count}` : ''}`, totalCost, totalGross, msg);
    state.lottery.lastDraw = {
      type: 'scratch',
      title: `${card.icon} ${card.name}${count > 1 ? `（${count}连刮）` : ''}`,
      spent: totalCost, gross: totalGross, net: netPrize, tax,
      badge: totalGross >= 100000 ? '👑 逆天改命头奖！' : (totalGross > totalCost ? `🎉 血赚！命中${hitCount}张` : (totalGross > 0 ? '回血小奖' : '公益先锋')),
      detail: msg
    };
    if (totalGross === 0) state.stats.mood = clamp(state.stats.mood - 1, 0, 100);
    else if (totalGross > totalCost) state.stats.mood = clamp(state.stats.mood + (totalGross >= 10000 ? 8 : 3), 0, 100);
    recordInstantDelta(state, beforeSnap, `刮刮乐·${card.name}`);
    showToast(totalGross > 0 ? `🎟️ ${msg}（实收 ${fmtMoney(netPrize)}）` : `😅 ${msg}`, totalGross >= 10000 ? 'success' : (totalGross > 0 ? 'primary' : 'warning'));
    checkAchievements(state); autoSave(state); render();
  }

  function playLottoDraw(mult = 1) {
    ensureV22State(state);
    if (state.age < 18) return showToast('需满 18 岁方可购买双色球大奖彩票！', 'warning');
    if (state.lottery.quarterlyBets >= 20) return showToast('本季理性购彩次数已达上限（20次），下季再搏头奖！', 'warning');
    const cost = 2 * mult;
    if (state.finance.cash < cost) return showToast(`现金不足，需 ${fmtMoney(cost)}`, 'error');

    const beforeSnap = captureMetricsSnapshot(state);
    state.finance.cash -= cost;
    state.lottery.quarterlyBets += 1;
    const lot = state.lottery;
    const myRed = lot.luckyRed || randomLuckyNumbers().red;
    const myBlue = lot.luckyBlue || randInt(1, 16);
    const luck = getLotteryLuckMult(state);

    // 结合真实球号展示与适度放大可体验概率（让人一生真有机会圆梦大奖！）
    const r = Math.random();
    let tier = 0; // 0=未中, 6..1
    let grossPerNote = 0;
    let tierName = '未中奖';
    let winRed, winBlue;

    const pickWrongNums = (exclude, count, maxN) => {
      const arr = [];
      while (arr.length < count) {
        const n = randInt(1, maxN);
        if (!exclude.includes(n) && !arr.includes(n)) arr.push(n);
      }
      return arr;
    };

    // 更贴合现实的双色球中奖概率（保留极小奇迹头奖梦想）
    if (r < 0.000015 * luck) {
      tier = 1;
      const singleTop = clamp(roundInt(rand(5000000, 10000000)), 5000000, 10000000);
      grossPerNote = Math.min(lot.jackpotPool, singleTop);
      tierName = '👑 一等奖（6+1全中头奖！！）';
      winRed = [...myRed]; winBlue = myBlue;
    } else if (r < 0.00015 * luck) {
      tier = 2;
      grossPerNote = roundInt(rand(120000, 380000));
      tierName = '🔥 二等奖（6红全中巨奖！）';
      winRed = [...myRed];
      winBlue = pickWrongNums([myBlue], 1, 16)[0];
    } else if (r < 0.0018 * luck) {
      tier = 3; grossPerNote = 3000; tierName = '✨ 三等奖（5红+1蓝）';
      winRed = [...myRed.slice(0, 5), ...pickWrongNums(myRed, 1, 33)].sort((a, b) => a - b);
      winBlue = myBlue;
    } else if (r < 0.012 * luck) {
      tier = 4; grossPerNote = 200; tierName = '🎉 四等奖（4红+1蓝）';
      winRed = [...myRed.slice(0, 4), ...pickWrongNums(myRed, 2, 33)].sort((a, b) => a - b);
      winBlue = myBlue;
    } else if (r < 0.045 * luck) {
      tier = 5; grossPerNote = 10; tierName = '五等奖（3红+1蓝）';
      winRed = [...myRed.slice(0, 3), ...pickWrongNums(myRed, 3, 33)].sort((a, b) => a - b);
      winBlue = myBlue;
    } else if (r < 0.09 * luck) {
      tier = 6; grossPerNote = 5; tierName = '六等奖（命中蓝球）';
      winRed = [...myRed.slice(0, 1), ...pickWrongNums(myRed, 5, 33)].sort((a, b) => a - b);
      winBlue = myBlue;
    } else {
      // 未中奖
      const matchR = randInt(0, 3);
      winRed = [...myRed.slice(0, matchR), ...pickWrongNums(myRed, 6 - matchR, 33)].sort((a, b) => a - b);
      winBlue = pickWrongNums([myBlue], 1, 16)[0];
    }

    const totalGross = tier === 1 ? Math.min(lot.jackpotPool, grossPerNote * mult) : grossPerNote * mult;
    if (tier === 1) lot.jackpotPool = Math.max(8000000, lot.jackpotPool - totalGross);
    const { tax, netPrize } = recordLotteryWin(state, `双色球(${mult}倍)`, cost, totalGross, tierName);
    recordInstantDelta(state, beforeSnap, `双色球(${mult}倍)`);

    lot.lastDraw = {
      type: 'lotto',
      title: `🔴🔵 双色球开奖（${mult}倍 · 投入 ${fmtMoney(cost)}）`,
      myRed, myBlue, winRed, winBlue,
      spent: cost, gross: totalGross, net: netPrize, tax,
      badge: tier === 1 ? '👑 天降头奖！！' : (tier === 2 ? '🔥 二等巨奖！' : (tier > 0 ? tierName : '差一点就暴富')),
      detail: totalGross > 0
        ? `${tierName}！税前 ${fmtMoney(totalGross)}${tax > 0 ? `，代扣20%偶然所得税 ${fmtMoney(tax)}，实发 ${fmtMoney(netPrize)}！` : `，实发 ${fmtMoney(netPrize)}！`}`
        : '本期未命中，蓝球擦肩而过，感谢助力公益！'
    };

    if (tier === 1 || tier === 2) {
      showToast(`🎊 卧槽中大奖了！！${tierName} 实发 ${fmtMoney(netPrize)}！`, 'success');
    } else if (totalGross > 0) {
      showToast(`🎉 ${tierName} +${fmtMoney(netPrize)}`, 'primary');
    } else {
      showToast('😅 本期双色球未中奖，再接再厉！', 'warning');
    }
    checkAchievements(state); autoSave(state); render();
  }

  function betSportsMatch(pickIdx, stake) {
    ensureV22State(state);
    if (state.age < 18) return showToast('需满 18 岁方可参与赛事竞猜！', 'warning');
    const m = state.lottery.currentMatch;
    if (!m || m.betDone) return showToast('本季焦点大战已结算，下季更新全新赛事！', 'warning');
    if (state.finance.cash < stake) return showToast(`现金不足，需 ${fmtMoney(stake)}`, 'error');

    const beforeSnap = captureMetricsSnapshot(state);
    state.finance.cash -= stake;
    m.betDone = true;
    const inv = m.odds.map(o => 1 / o);
    const invSum = inv.reduce((a, b) => a + b, 0);
    const probs = inv.map(v => v / invSum);
    const roll = Math.random();
    let resultIdx = 2;
    if (roll < probs[0]) resultIdx = 0;
    else if (roll < probs[0] + probs[1]) resultIdx = 1;

    const labels = [`${m.home} 胜`, '平局/加时', `${m.away} 胜`];
    const won = resultIdx === pickIdx;
    const gross = won ? roundInt(stake * m.odds[pickIdx]) : 0;
    const detail = won
      ? `🔥 绝杀命中！赛果「${labels[resultIdx]}」（赔率 ${m.odds[pickIdx]}x），狂揽 ${fmtMoney(gross)}！`
      : `💨 爆冷翻车！赛果「${labels[resultIdx]}」，你押的「${labels[pickIdx]}」打水漂，步行街天台排队+1！`;
    const { tax, netPrize } = recordLotteryWin(state, `赛事竞猜·${m.home}vs${m.away}`, stake, gross, detail);
    state.lottery.lastDraw = {
      type: 'sports',
      title: `${m.league} · ${m.home} vs ${m.away}`,
      spent: stake, gross, net: netPrize, tax,
      badge: won ? `🏆 猜中 ${m.odds[pickIdx]}x` : '🌬️ 天台吹风',
      detail
    };
    state.stats.mood = clamp(state.stats.mood + (won ? 7 : -4), 0, 100);
    recordInstantDelta(state, beforeSnap, `竞猜·${m.home}vs${m.away}`);
    showToast(won ? `⚽ 绝杀红单！净收 ${fmtMoney(netPrize)}！` : '💨 竞猜翻车，理性看球莫上头！', won ? 'success' : 'warning');
    checkAchievements(state); autoSave(state); render();
  }

  function refreshMatchCandidates(channel) {
    const fee = channel === 'elite' ? 20000 : (channel === 'matchmaker' ? 3000 : 0);
    if (state.finance.cash < fee) return showToast(`需活动/红娘费 ${fmtMoney(fee)}`, 'error');
    if (fee > 0) state.finance.cash -= fee;
    state.romance.candidates = generateCandidates(state, channel);
    showToast('已刷新本季相亲/邂逅人选！', 'success'); autoSave(state); render();
  }
  function pursueCandidate(candId) {
    ensureV22State(state);
    if (state.romance.partner) return showToast('请先专心经营当前感情', 'warning');
    const c = state.romance.candidates.find(x => x.id === candId);
    if (!c) return;
    const nw = calcNetWorth(state);
    const b = state.body || { looks: 65, height: 172 };
    const sh = getBodyShape(state);
    const heightBonus = state.gender === '男'
      ? (b.height >= 180 ? 8 : (b.height >= 175 ? 4 : (b.height < 168 ? -4 : 0)))
      : (b.height >= 162 && b.height <= 173 ? 5 : 1);
    const shapeBonus = sh.key === 'fit' ? 8 : (sh.key === 'normal' ? 3 : (sh.key === 'fat' ? -7 : (sh.key === 'obese' ? -13 : 0)));
    let score = state.stats.charm * 0.35 + (b.looks || 65) * 0.32 + state.stats.eq * 0.42 + state.education.degreeRank * 2.2
      + heightBonus + shapeBonus
      + (state.assets.houses.length > 0 ? 14 : 0) + (state.assets.cars.some(x => x.templateId !== 'ebike') ? 6 : 0)
      + (state.career.trackId === 'gov' || state.career.trackId === 'media' ? 9 : 0) + Math.min(24, Math.log10(Math.max(10000, nw)) * 3.5);
    const req = { poor: 54, working: 68, welloff: 84, rich: 102, elite: 122 }[c.familyKey] || 72;
    if (Math.random() < clamp(0.5 + (score - req) * 0.015, 0.14, 0.94)) {
      state.romance.status = 'dating'; state.romance.partner = { ...c }; state.romance.datingQuarters = 1; state.romance.candidates = [];
      state.stats.mood = clamp(state.stats.mood + 8, 0, 100);
      addLog(state, '脱单啦', `与${c.name}（${c.job}）确立恋爱关系！`, `${c.familyLabel}，年入${fmtMoney(c.quarterlyIncome * 4)}，性格「${c.personality}」，支持度 ${c.support}。`);
      showToast(`❤️ 牵手成功！与 ${c.name} 恋爱了！`, 'success');
    } else {
      state.stats.mood = clamp(state.stats.mood - 3, 0, 100);
      state.romance.candidates = state.romance.candidates.filter(x => x.id !== candId);
      showToast('遗憾发了好人卡，去健身穿搭提升颜值实力，或再刷一批缘分吧！', 'warning');
    }
    autoSave(state); render();
  }
  function partnerInteract(act) {
    const p = state.romance.partner;
    if (!p) return;
    if (act === 'date') {
      if (state.finance.cash < 2000) return showToast('约会需¥2,000', 'error');
      if (!spendQuarterAP(state, 1, '浪漫约会')) return;
      state.finance.cash -= 2000; p.affection = clamp(p.affection + randInt(7, 13), 0, 100); applyStatDelta(state, { mood: 5, energy: -2 });
      showToast(`浪漫约会（精力-1点）！感情值升至 ${p.affection}`, 'success');
    } else if (act === 'travel') {
      if (state.finance.cash < 8000) return showToast('甜蜜出游需¥8,000', 'error');
      if (!spendQuarterAP(state, 2, '甜蜜出游')) return;
      state.finance.cash -= 8000; p.affection = clamp(p.affection + randInt(12, 18), 0, 100); p.support = clamp(p.support + 3, 0, 100); applyStatDelta(state, { mood: 8, health: 2, energy: 6 }); adjustBody(state, { exercise: 4, diet: 3 });
      showToast(`与${p.name}甜蜜短途旅行（精力-2点），感情与支持度大涨！`, 'success');
    } else if (act === 'deep_talk') {
      if (!spendQuarterAP(state, 1, '交心沟通')) return;
      p.affection = clamp(p.affection + randInt(4, 8), 0, 100); p.support = clamp(p.support + 2, 0, 100); applyStatDelta(state, { mood: 4, eq: 1, energy: -3 });
      showToast(`与${p.name}交心长谈（精力-1点），彼此更理解了！`, 'success');
    } else if (act === 'help_career') {
      if (state.finance.cash < 5000) return showToast('支持事业需准备¥5,000', 'error');
      if (!spendQuarterAP(state, 1, '支持伴侣事业')) return;
      state.finance.cash -= 5000; p.support = clamp(p.support + 5, 0, 100); p.affection = clamp(p.affection + 6, 0, 100);
      p.quarterlyIncome = roundInt(p.quarterlyIncome * 1.08);
      showToast(`全力支持${p.name}充电升职（精力-1点），对方年入涨至 ${fmtMoneyShort(p.quarterlyIncome * 4)}！`, 'success');
    } else if (act === 'gift') {
      if (state.finance.cash < 12000) return showToast('精选礼物需¥1.2万', 'error');
      state.finance.cash -= 12000; p.affection = clamp(p.affection + randInt(14, 22), 0, 100); p.support = clamp(p.support + 3, 0, 100);
      showToast('礼物正中下怀，感情值与支持度大涨！', 'success');
    } else if (act === 'propose') {
      if (state.age < 20) return showToast('需满20岁领证', 'warning');
      if (p.affection < 72) return showToast(`感情值需≥72（当前${p.affection}）`, 'warning');
      const weddingCost = roundInt(35000 * state.city.livingMult);
      if (state.finance.cash < weddingCost) return showToast(`办婚礼需 ${fmtMoney(weddingCost)}`, 'error');
      state.finance.cash -= weddingCost;
      const ownAid = (state.parents.fatherAlive || state.parents.motherAlive) ? roundInt(state.origin.marriageAid * (state.romance.exCount === 0 ? 1 : 0.3)) : 0;
      const totalGift = ownAid + p.familyAid;
      state.finance.cash += totalGift; state.romance.status = 'married'; state.romance.marriedQuarters = 1;
      state.stats.mood = clamp(state.stats.mood + 14, 0, STAT_CAPS.mood);
      addLog(state, '步入婚姻', `💍 与${p.name}领证举办婚礼！`, `婚后伴侣年入 ${fmtMoney(p.quarterlyIncome * 4)} 将并入家庭账本。己方资助 ${fmtMoney(ownAid)}，对方支持 ${p.familyAid >= 0 ? '+' : ''}${fmtMoney(p.familyAid)}。`);
      showToast(`🎉 新婚大喜！伴侣收入已并入家庭账本`, 'success');
    } else if (act === 'baby') {
      if (state.romance.status !== 'married') return showToast('婚后才可备孕生娃', 'warning');
      if (state.children.length >= 3) return showToast('已有3个吞金兽啦！', 'warning');
      const motherAge = state.gender === '女' ? state.age : p.age;
      if (motherAge > 46) return showToast('已超过适龄生育窗口', 'warning');
      if (state.finance.cash < 18000) return showToast('产检月子需准备¥1.8万', 'error');
      state.finance.cash -= 18000;
      const isTwin = Math.random() < 0.08 && state.children.length <= 1;
      const c1 = createChild(state, isTwin); state.children.push(c1);
      if (isTwin) {
        const c2 = createChild(state, true); state.children.push(c2);
        addLog(state, '双胞胎', `👶👶 喜得双胞胎「${c1.name}」「${c2.name}」！`, '双倍幸福与惊喜，全家沸腾！');
        showToast(`🎊 哇！双胞胎「${c1.name}」「${c2.name}」！`, 'success');
      } else {
        addLog(state, '喜得贵子', `👶 宝宝「${c1.name}」平安降生！`, `天赋「${c1.talent}」，正式晋升父母！`);
        showToast(`👶 宝宝「${c1.name}」诞生！`, 'success');
      }
      state.stats.mood = clamp(state.stats.mood + 12, 0, STAT_CAPS.mood);
    } else if (act === 'breakup') {
      const wasMarried = state.romance.status === 'married';
      if (wasMarried) {
        const split = roundInt(Math.max(0, state.finance.cash * 0.35));
        state.finance.cash -= split;
        addLog(state, '离婚', `与${p.name}协议离婚`, `分割流动财产 ${fmtMoney(split)}，各自安好。`);
      } else {
        addLog(state, '分手', `与${p.name}和平分手`, '挥别错的才能和对的相逢，不合适无需勉强结婚。');
      }
      state.romance.status = 'single'; state.romance.exCount += 1; state.romance.partner = null;
      state.stats.mood = clamp(state.stats.mood - 8, 0, STAT_CAPS.mood); state.romance.candidates = generateCandidates(state, 'mixed');
      showToast(wasMarried ? '已协议离婚' : '已和平分手，继续探索缘分', 'warning');
    }
    checkAchievements(state); autoSave(state); render();
  }

  // v5.3 老年父母性格听劝率判定（不同性格决定老了之后听不听你的建议）
  function getParentComplianceRate(s) {
    if (!s || !s.parents) return 60;
    const traitBase = {
      open: 82, gentle: 78, optimist: 74, warm_busy: 64,
      pragmatic: 52, anxious: 46, strict: 40, strong: 32
    };
    const scores = [];
    if (s.parents.fatherAlive && s.parents.fatherTrait) scores.push(traitBase[s.parents.fatherTrait.key] ?? 58);
    if (s.parents.motherAlive && s.parents.motherTrait) scores.push(traitBase[s.parents.motherTrait.key] ?? 58);
    const avgBase = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 58;
    const relMod = ((s.parents.relation || 65) - 60) * 0.35;
    const eqMod = ((s.stats && s.stats.eq ? s.stats.eq : 55) - 55) * 0.25;
    return clamp(Math.round(avgBase + relMod + eqMod), 18, 94);
  }

  function getParentRefusalLine(s, topic) {
    const keys = [];
    if (s.parents.fatherAlive && s.parents.fatherTrait) keys.push(s.parents.fatherTrait.key);
    if (s.parents.motherAlive && s.parents.motherTrait) keys.push(s.parents.motherTrait.key);
    if (keys.includes('strong') || keys.includes('strict')) {
      return topic === 'livein'
        ? '「我自己在老屋住得自在，用不着你安排！」（性格强势/重规，婉拒了你的提议）'
        : '「我吃过的盐比你吃过的米还多，身子骨硬朗得很，少管我！」';
    }
    if (keys.includes('pragmatic')) {
      return topic === 'checkup'
        ? '「医院做个检查动辄好几千，没病别瞎花冤枉钱！」（务实节俭，舍不得花钱）'
        : '「老房子住着省钱又清静，搬过去水电物业都贵！」';
    }
    if (keys.includes('anxious')) {
      return topic === 'scam'
        ? '「养生群里张教授讲得头头是道，人家比你懂保养！」（听信养生群，一时劝不动）'
        : '「去医院查出毛病更吓人，我心里有数，你别瞎操心了！」';
    }
    return '二老笑着摆摆手，暂时还是习惯按自己的老办法过日子，下次再耐心劝劝吧。';
  }

  function adviseParents(topic) {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    const maxPAge = Math.max(state.parents.fatherAlive ? state.parents.fatherAge : 0, state.parents.motherAlive ? state.parents.motherAge : 0);
    if (maxPAge < 60) return showToast('父母年满60岁后解锁老年健康与生活劝导', 'warning');
    const curQ = state.age * 4 + state.quarter;
    if (state.flags.parentAdviseQ === curQ) return showToast('本季度已劝导过父母，给二老一点消化时间吧', 'warning');
    if (topic === 'checkup' && state.finance.cash < 3000) return showToast('安排全面体检需准备¥3,000', 'error');
    if (!spendQuarterAP(state, 1, '耐心劝导父母')) return;

    state.flags.parentAdviseQ = curQ;
    const rate = getParentComplianceRate(state);
    const listened = Math.random() * 100 < rate;
    if (listened) {
      if (topic === 'checkup') {
        state.finance.cash -= 3000;
        state.parents.health = clamp((state.parents.health || 70) + randInt(8, 13), 0, 100);
        state.parents.relation = clamp(state.parents.relation + 5, 0, 100);
        addLog(state, '孝心劝导', `父母听劝完成全面体检（听劝率${rate}%）`, '及早调理了血压血脂隐患，二老身体硬朗了许多！');
        showToast(`✅ 父母听劝去体检了（${rate}%）！父母健康大幅提升`, 'success');
      } else if (topic === 'scam') {
        state.parents.relation = clamp(state.parents.relation + 4, 0, 100);
        const saved = roundInt(rand(8000, 26000));
        state.origin.familyAssets = (state.origin.familyAssets || 0) + saved;
        addLog(state, '防骗成功', `成功劝退保健品骗局（听劝率${rate}%）`, `父母听进你的话退掉了高价“神药”，守住家庭养老钱 ${fmtMoney(saved)}！`);
        showToast(`✅ 劝退保健品骗局成功（${rate}%）！保住家庭积蓄 ${fmtMoneyShort(saved)}`, 'success');
      } else {
        state.parents.health = clamp((state.parents.health || 70) + randInt(5, 9), 0, 100);
        state.parents.relation = clamp(state.parents.relation + 3, 0, 100);
        adjustBody(state, { diet: 3, exercise: 3 });
        addLog(state, '孝心劝导', `父母接受清淡饮食与散步建议（听劝率${rate}%）`, '二老开始早晚散步、少油少盐，精气神肉眼可见变好！');
        showToast(`✅ 父母欣然采纳养生建议（${rate}%）！健康+`, 'success');
      }
      applyStatDelta(state, { mood: 4, eq: 1 });
    } else {
      const line = getParentRefusalLine(state, topic);
      state.parents.relation = clamp(state.parents.relation - 2, 0, 100);
      applyStatDelta(state, { mood: -2 });
      addLog(state, '代际沟通', `劝导父母未果（听劝率${rate}%）`, line);
      showToast(`😅 父母没听你的（${rate}%）：${line}`, 'warning');
    }
    autoSave(state); render();
  }

  // v5.5 原生家庭资产知情等级（0未知/1凭学识洞察大概/2父母透露大概/3交由接手打理）
  function fmtApproxRange(val, spread = 0.28) {
    const v = Math.max(0, roundInt(val || 0));
    if (v < 20000) return '数万元以内';
    const step = v >= 10000000 ? 1000000 : (v >= 1000000 ? 100000 : (v >= 100000 ? 10000 : 5000));
    const lo = Math.max(step, Math.floor((v * (1 - spread)) / step) * step);
    const hi = Math.max(lo + step, Math.ceil((v * (1 + spread)) / step) * step);
    return `约 ${fmtMoneyShort(lo)} ~ ${fmtMoneyShort(hi)}`;
  }

  function getFamilyAssetDisplay(s) {
    const real = Math.max(0, roundInt((s && s.origin && s.origin.familyAssets) || 0));
    const p = (s && s.parents) || {};
    const reveal = p.assetsHandedOver ? 3 : (typeof p.assetReveal === 'number' ? p.assetReveal : 0);
    if (reveal >= 3) {
      return { level: 3, badge: '已接手打理', tone: 'badge-success', short: `${fmtMoneyShort(real)}（已接手）`, text: fmtMoney(real), desc: '父母已将家庭资产交由你打理，每季按你的学识理财稳健生息，也可按需支取。' };
    }
    if (reveal === 2) {
      const rng = fmtApproxRange(real, 0.14);
      return { level: 2, badge: '父母透露大概', tone: 'badge-primary', short: rng, text: rng, desc: '父母向你透露了大致家底范围（具体账目仍由二老自行保管）。' };
    }
    if (reveal === 1) {
      const rng = fmtApproxRange(real, 0.28);
      return { level: 1, badge: '洞察估算大概', tone: 'badge-warning', short: rng, text: rng, desc: '你凭学识智力与日常观察推算出家里的大概区间，并非精确数字。' };
    }
    return { level: 0, badge: '家底保密', tone: 'badge-muted', short: `暂未透露（${s && s.origin ? s.origin.label : '普通家庭'}）`, text: `🔒 父母暂未透露（印象：${s && s.origin ? s.origin.label : '普通家庭'}）`, desc: '父母尚未向你交底。满12岁可凭学识/智力/情商观察洞察大概，满18岁可向父母打听，满24岁可请求接手打理。' };
  }

  function getProbeAssetsRate(s) {
    const iq = (s.stats && s.stats.intellect) || 40;
    const eq = (s.stats && s.stats.eq) || 40;
    const deg = (s.education && s.education.degreeRank) || 0;
    return clamp(Math.round(22 + (iq - 40) * 0.65 + (eq - 40) * 0.65 + deg * 2.5), 18, 92);
  }

  function getAskAssetsRate(s) {
    const comp = getParentComplianceRate(s);
    const ageBonus = s.age >= 26 ? 10 : (s.age >= 22 ? 5 : 0);
    return clamp(Math.round(comp * 0.85 + ageBonus), 15, 92);
  }

  function getManageAssetsRate(s) {
    const comp = getParentComplianceRate(s);
    const iq = (s.stats && s.stats.intellect) || 40;
    const eq = (s.stats && s.stats.eq) || 40;
    const maxPAge = Math.max(s.parents.fatherAlive ? s.parents.fatherAge : 0, s.parents.motherAlive ? s.parents.motherAge : 0);
    const elderBoost = maxPAge >= 65 ? 24 : (maxPAge >= 58 ? 14 : 0);
    const skillMod = Math.round((iq - 55) * 0.3 + (eq - 55) * 0.3);
    return clamp(Math.round(comp * 0.65 + elderBoost + skillMod), 12, 92);
  }

  function probeFamilyAssets() {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (state.age < 12) return showToast('满12岁后才具备观察洞察家底的认知能力', 'warning');
    if ((state.parents.assetReveal || 0) >= 1) return showToast('你已经大致摸清家里家底区间啦！', 'warning');
    const curQ = state.age * 4 + state.quarter;
    if (state.flags.assetProbeQ === curQ) return showToast('本季度已观察推测过，提升智力/情商下季再试试', 'warning');
    if (!spendQuarterAP(state, 1, '观察洞察家底')) return;
    state.flags.assetProbeQ = curQ;
    const rate = getProbeAssetsRate(state);
    if (Math.random() * 100 < rate) {
      state.parents.assetReveal = Math.max(state.parents.assetReveal || 0, 1);
      const disp = getFamilyAssetDisplay(state);
      addLog(state, '洞察家底', `凭学识与情商看穿家里大概情况（成功率${rate}%）`, `通过日常开销、房产与父母言谈，你推算出家里家底 ${disp.text}（仅大概区间）。`);
      showToast(`🔍 洞察成功（${rate}%）！推测家里家底 ${disp.text}`, 'success');
    } else {
      showToast(`🔍 父母把账目藏得很严实（成功率${rate}%），暂时没看出眉目，提升学识/智力/情商后再来！`, 'warning');
    }
    autoSave(state); render();
  }

  function askParentsAssets() {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (state.age < 18) return showToast('满18岁成年后才好向父母打听家底', 'warning');
    if ((state.parents.assetReveal || 0) >= 2) return showToast('父母已经向你透露过家里大致情况了！', 'warning');
    const curQ = state.age * 4 + state.quarter;
    if (state.flags.assetAskQ === curQ) return showToast('本季度刚问过，老追着问父母会反感哦', 'warning');
    if (!spendQuarterAP(state, 1, '向父母打听家底')) return;
    state.flags.assetAskQ = curQ;
    const rate = getAskAssetsRate(state);
    if (Math.random() * 100 < rate) {
      state.parents.assetReveal = Math.max(state.parents.assetReveal || 0, 2);
      state.parents.relation = clamp(state.parents.relation + 3, 0, 100);
      const disp = getFamilyAssetDisplay(state);
      addLog(state, '家庭沟通', `父母敞开心扉透露大致家底（成功率${rate}%）`, `父母跟你交了个大概的底：家里目前家底 ${disp.text}，嘱咐你心里有数、踏实奋斗。`);
      showToast(`💬 父母愿意透露了（${rate}%）！家里大概有 ${disp.text}`, 'success');
    } else {
      state.parents.relation = clamp(state.parents.relation - 1, 0, 100);
      const refuse = getParentRefusalLine(state, 'assets');
      addLog(state, '家庭沟通', `向父母打听家底未果（成功率${rate}%）`, `父母暂时不愿细说：${refuse}`);
      showToast(`😅 父母没松口（${rate}%）：怕你眼高手低，暂时不愿透露！`, 'warning');
    }
    autoSave(state); render();
  }

  function requestManageFamilyAssets() {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (state.age < 24) return showToast('需满24岁步入社会后才可请求接手打理家庭资产', 'warning');
    if (state.parents.assetsHandedOver) return showToast('你已经接手打理家庭资产了！', 'warning');
    const curQ = state.age * 4 + state.quarter;
    if (state.flags.assetManageQ === curQ) return showToast('本季度已提过接手请求，下季再沟通吧', 'warning');
    if (!spendQuarterAP(state, 1, '请求接手家庭资产')) return;
    state.flags.assetManageQ = curQ;
    const rate = getManageAssetsRate(state);
    if (Math.random() * 100 < rate) {
      state.parents.assetsHandedOver = true;
      state.parents.assetReveal = 3;
      state.parents.relation = clamp(state.parents.relation + 6, 0, 100);
      addLog(state, '家业交接', `父母同意将家庭资产交由你接手打理（成功率${rate}%）`, `二老把存折与家底全权托付给你：精确余额 ${fmtMoney(state.origin.familyAssets || 0)}！`);
      showToast(`🤝 父母同意交由你接手打理（${rate}%）！家底精确余额 ${fmtMoneyShort(state.origin.familyAssets || 0)}`, 'success');
    } else {
      addLog(state, '家庭沟通', `请求接手家庭资产被婉拒（成功率${rate}%）`, '二老觉得自己还能管账，等亲密度更高、父母更年迈或你更稳重后再谈吧。');
      showToast(`😅 父母暂不同意交出掌管权（${rate}%）：「养老钱还是自己攥着踏实！」`, 'warning');
    }
    autoSave(state); render();
  }

  function withdrawFamilyAssets() {
    if (!state.parents.assetsHandedOver) return showToast('需先获得父母同意接手打理后才可支取', 'warning');
    const curQ = state.age * 4 + state.quarter;
    if (state.flags.assetWithdrawQ === curQ) return showToast('本季度已从家庭资产支取过资金，下季再来', 'warning');
    const avail = Math.max(0, roundInt(state.origin.familyAssets || 0));
    if (avail < 10000) return showToast('家庭资产余额不足¥1万，留给父母当应急养老钱吧', 'warning');
    const amt = roundInt(avail * 0.25);
    state.flags.assetWithdrawQ = curQ;
    state.origin.familyAssets = Math.max(0, avail - amt);
    state.finance.cash += amt;
    state.parents.relation = clamp(state.parents.relation - 2, 0, 100);
    addLog(state, '动用家底', `从接手的家庭资产支取 ${fmtMoney(amt)}`, `用于个人事业/置业周转，家庭资产剩余 ${fmtMoney(state.origin.familyAssets)}。`);
    showToast(`💸 已支取 ${fmtMoneyShort(amt)} 至个人现金（余 ${fmtMoneyShort(state.origin.familyAssets)}）`, 'success');
    autoSave(state); render();
  }

  function visitParents(giveMoney) {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (giveMoney) {
      if (state.finance.cash < 10000) return showToast('现金不足¥1万', 'error');
      state.finance.cash -= 10000;
      state.origin.familyAssets = (state.origin.familyAssets || 0) + 10000;
      state.parents.relation = clamp(state.parents.relation + 10, 0, 100);
      state.parents.health = clamp(state.parents.health + 6, 0, 100);
      state.stats.mood = clamp(state.stats.mood + 5, 0, STAT_CAPS.mood);
      showToast('孝敬父母¥1万（已汇入父母资产），二老笑得合不拢嘴！', 'success');
    } else {
      if (!spendQuarterAP(state, 1, '回家陪伴父母')) return;
      state.parents.relation = clamp(state.parents.relation + 5, 0, 100);
      applyStatDelta(state, { mood: 3, energy: -2 });
      adjustBody(state, { diet: 4 });
      showToast(`回家吃了顿家常菜（精力-1点，饮食+4），心里暖洋洋。`, 'success');
    }
    autoSave(state); render();
  }
  function toggleParentsLiveIn() {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (!state.parents.livingWith) {
      if (state.assets.houses.length === 0) return showToast('需先拥有自住房才方便接父母同住照顾孙辈', 'warning');
      const maxPAge = Math.max(state.parents.fatherAlive ? state.parents.fatherAge : 0, state.parents.motherAlive ? state.parents.motherAge : 0);
      if (maxPAge >= 60) {
        const rate = getParentComplianceRate(state);
        if (Math.random() * 100 >= rate) {
          const line = getParentRefusalLine(state, 'livein');
          addLog(state, '家庭沟通', `接父母同住遭婉拒（听劝率${rate}%）`, line);
          showToast(`😅 父母暂不愿搬来（听劝率${rate}%）：${line}`, 'warning');
          autoSave(state); render();
          return;
        }
      }
      state.parents.livingWith = true;
      state.parents.relation = clamp(state.parents.relation + 8, 0, 100);
      addLog(state, '家庭同住', '接父母搬来一起住', '长辈帮忙照看孩子、彼此照应（偶尔也可能有生活观念小摩擦）。');
      showToast('🏡 父母欣然同意搬来同住！可照看家人与孩子', 'success');
    } else {
      state.parents.livingWith = false;
      state.parents.relation = clamp(state.parents.relation - 3, 0, 100);
      showToast('已安排父母回老屋分住，周末常去探望', 'warning');
    }
    autoSave(state); render();
  }
  function hireNanny() {
    if (!Array.isArray(state.nannies)) state.nannies = [];
    if (state.age < 20) return showToast('需满20岁且独立成家后聘请保姆', 'warning');
    if (state.nannies.length >= 2) return showToast('最多同时聘请 2 位保姆照顾家人', 'warning');
    const qSalary = roundInt(12000 * state.city.livingMult);
    if (state.finance.cash < qSalary) return showToast(`聘请保姆需预付首季工资 ${fmtMoney(qSalary)}`, 'error');
    state.finance.cash -= qSalary;
    const nanny = { id: uid(), name: randomFullName('女'), qSalary, quality: randInt(60, 92) };
    state.nannies.push(nanny);
    addLog(state, '家庭雇佣', `聘请保姆「${nanny.name}」`, `每季工资 ${fmtMoney(qSalary)}，负责照料老人孩子与家务，减轻精力消耗。`);
    showToast(`🧹 已聘请保姆 ${nanny.name}（${state.nannies.length}/2）`, 'success');
    autoSave(state); render();
  }
  function fireNanny(nannyId) {
    if (!Array.isArray(state.nannies)) return;
    const idx = state.nannies.findIndex(n => n.id === nannyId);
    if (idx < 0) return;
    const n = state.nannies[idx];
    state.nannies.splice(idx, 1);
    showToast(`已辞退保姆 ${n.name}`, 'warning');
    autoSave(state); render();
  }
  function hireChef() {
    if (state.age < 20) return showToast('需满20岁独立生活后聘请私厨上门', 'warning');
    if (state.privateChef) return showToast(`已聘请私厨 ${state.privateChef.name}`, 'warning');
    const qSalary = roundInt(18000 * state.city.livingMult);
    if (state.finance.cash < qSalary) return showToast(`聘请私厨上门需预付首季薪酬 ${fmtMoney(qSalary)}`, 'error');
    state.finance.cash -= qSalary;
    const chef = { id: uid(), name: randomFullName(Math.random() < 0.65 ? '男' : '女'), qSalary, style: pick(['营养养生派', '粤菜低脂派', '淮扬清淡派', '地中海轻食派']) };
    state.privateChef = chef;
    ensureV22State(state);
    state.body.diet = clamp(roundInt((state.body.diet ?? 60) + 8), 5, 94);
    addLog(state, '家庭雇佣', `聘请私人厨师「${chef.name}」上门做饭`, `${chef.style}，每季 ${fmtMoney(qSalary)}，三餐科学配餐大幅提升饮食健康度！`);
    showToast(`👨‍🍳 已聘请私厨 ${chef.name}（${chef.style}），饮食+8！`, 'success');
    autoSave(state); render();
  }
  function fireChef() {
    if (!state.privateChef) return;
    const name = state.privateChef.name;
    state.privateChef = null;
    showToast(`已解约私厨 ${name}`, 'warning');
    autoSave(state); render();
  }
  function hairCareAction(mode) {
    ensureV22State(state);
    const b = state.body;
    const curQ = state.age * 4 + (state.quarter || 1);
    if (mode === 'prevent') {
      if (state.finance.cash < 1500) return showToast('提前防脱养护需¥1,500', 'error');
      if (!spendQuarterAP(state, 1, '防脱养护')) return;
      state.finance.cash -= 1500;
      b.hair = clamp(roundInt((b.hair ?? 92) + randInt(5, 8)), 5, 100);
      b.hairPreventUntilQ = Math.max(b.hairPreventUntilQ || 0, curQ + 4);
      applyStatDelta(state, { mood: 2 });
      recomputeDynamicLooks(state);
      showToast(`🧴 完成防脱头皮养护（精力-1点）！发量升至 ${b.hair}，未来4季脱发风险减半！`, 'success');
    } else if (mode === 'treat') {
      if ((b.hair ?? 92) >= 85) return showToast('发量依然浓密，做「提前预防」即可无需吃药！', 'warning');
      if (state.finance.cash < 3800) return showToast('皮肤科医学治疗需¥3,800', 'error');
      if (!spendQuarterAP(state, 1, '医学防脱治疗')) return;
      state.finance.cash -= 3800;
      if (Math.random() < 0.78) {
        const gain = randInt(10, 15);
        b.hair = clamp(roundInt((b.hair ?? 92) + gain), 5, 92);
        applyStatDelta(state, { charm: 2, mood: 3 });
        recomputeDynamicLooks(state);
        addLog(state, '生发治疗', '坚持皮肤科医学治疗见效！', `新绒毛肉眼可见长出，发量+${gain}（当前${b.hair}），魅力与颜值回升！`);
        showToast(`💊 医学治疗见效（精力-1点）！发量+${gain} → ${b.hair}`, 'success');
      } else {
        b.hair = clamp(roundInt((b.hair ?? 92) + 3), 5, 92);
        applyStatDelta(state, { mood: -2 });
        recomputeDynamicLooks(state);
        showToast('💊 处于用药初期狂脱适应期（发量+3），医生嘱咐坚持疗程！', 'warning');
      }
    } else if (mode === 'transplant') {
      if ((b.hair ?? 92) >= 72) return showToast('发量≥72暂无需植发手术，可先用预防或药物治疗', 'warning');
      if (state.finance.cash < 28000) return showToast('专业毛囊植发手术需¥2.8万', 'error');
      if (!spendQuarterAP(state, 2, '毛囊植发手术')) return;
      state.finance.cash -= 28000;
      const gain = randInt(28, 36);
      b.hair = clamp(roundInt((b.hair ?? 92) + gain), 5, 90);
      b.hasWig = false;
      applyStatDelta(state, { charm: 6, mood: 8, energy: -4 });
      adjustBody(state, { looks: 5 });
      recomputeDynamicLooks(state);
      addLog(state, '毛囊植发', '完成专业微针植发手术！', `花费¥2.8万重塑发际线，发量跃升至 ${b.hair}，年轻十岁、颜值与魅力强势回归！`);
      showToast(`🏥 植发手术大成功（精力-2点）！发量升至 ${b.hair}，颜值魅力大涨！`, 'success');
    } else if (mode === 'wig') {
      if (b.hasWig) return showToast('已佩戴定制高定真发假发！', 'warning');
      if ((b.hair ?? 92) >= 65) return showToast('发量≥65还不需要戴假发哦', 'warning');
      if (state.finance.cash < 6500) return showToast('定制高端真发假发需¥6,500', 'error');
      state.finance.cash -= 6500;
      b.hasWig = true;
      applyStatDelta(state, { charm: 5, mood: 5 });
      adjustBody(state, { looks: 4 });
      recomputeDynamicLooks(state);
      addLog(state, '形象管理', '定制高端逼真真发假发', '花费¥6,500完美遮盖脱发尴尬，抵消 85% 掉发颜值与魅力扣分！');
      showToast('🎩 戴上高定真发假发！颜值魅力瞬间回春（抵消85%掉发影响）', 'success');
    }
    autoSave(state); render();
  }
  function setChildEduStyle(childId, style) {
    const c = state.children.find(x => x.id === childId);
    if (!c) return;
    c.eduStyle = style;
    showToast(`已切换 ${c.name} 为「${{ normal: '快乐放养', cram: '课外培优', elite: '精英私教' }[style]}」`, 'success');
    autoSave(state); render();
  }
  function accompanyChild(childId, mode = 'study') {
    const c = state.children.find(x => x.id === childId);
    if (!c) return;
    if (!c.direction) c.direction = '稳步成长';
    const apCost = mode === 'travel' ? 2 : 1;
    if (mode === 'travel' && state.finance.cash < 5000) return showToast('亲子出游需¥5,000', 'error');
    if (mode === 'interest' && state.finance.cash < 2000) return showToast('兴趣特长启蒙需¥2,000', 'error');
    if (mode === 'finance' && c.age < 10) return showToast('孩子满10岁后解锁财商与独立观引导', 'warning');
    if (mode === 'career_guide' && c.age < 16) return showToast('孩子满16岁后解锁升学择业方向规划', 'warning');
    if (!spendQuarterAP(state, apCost, `陪伴引导${c.name}`)) return;

    if (mode === 'travel') {
      state.finance.cash -= 5000;
      c.bond = clamp(c.bond + 12, 0, 100); c.happiness = clamp(c.happiness + 12, 0, 100); c.health = clamp(c.health + 4, 0, 100);
      c.direction = '眼界开阔';
      applyStatDelta(state, { mood: 6, energy: 3 });
      adjustBody(state, { exercise: 5, diet: 2 });
      showToast(`带 ${c.name} 亲子看世界（精力-2点），眼界大开、笑容满面！`, 'success');
    } else if (mode === 'sport') {
      c.health = clamp(c.health + 6, 0, 100); c.happiness = clamp(c.happiness + 6, 0, 100); c.bond = clamp(c.bond + 6, 0, 100);
      if (['沉迷屏幕', '略显贪玩'].includes(c.direction)) c.direction = '阳光自律';
      applyStatDelta(state, { health: 2, energy: -2, mood: 3 });
      adjustBody(state, { exercise: 7, fit: 3 });
      showToast(`陪 ${c.name} 户外强身（精力-1点，自己锻炼+7），体格棒棒！`, 'success');
    } else if (mode === 'talk') {
      c.bond = clamp(c.bond + 9, 0, 100); c.happiness = clamp(c.happiness + 7, 0, 100);
      if (['青春叛逆', '沉迷屏幕', '略显贪玩'].includes(c.direction)) c.direction = '心态阳光';
      applyStatDelta(state, { mood: 4, eq: 2, energy: -2 });
      showToast(`和 ${c.name} 深度谈心疏导（精力-1点），成功引导孩子走向正轨！`, 'success');
    } else if (mode === 'interest') {
      state.finance.cash -= 2000;
      c.intellect = clamp(c.intellect + 2, 0, 96); c.happiness = clamp(c.happiness + 7, 0, 100); c.bond = clamp(c.bond + 7, 0, 100);
      c.direction = '热爱探索';
      applyStatDelta(state, { mood: 4, energy: -2 });
      showToast(`带 ${c.name} 探索艺术/科创兴趣（精力-1点），孩子眼里闪着光！`, 'success');
    } else if (mode === 'finance') {
      c.intellect = clamp(c.intellect + 2, 0, 96); c.bond = clamp(c.bond + 6, 0, 100);
      c.careerBonus = Math.min(1.45, +((c.careerBonus || 1) + 0.06).toFixed(2));
      c.direction = '独立理智';
      applyStatDelta(state, { eq: 1, mood: 3, energy: -2 });
      showToast(`给 ${c.name} 做财商与独立观启蒙（精力-1点），未来收入潜力提升！`, 'success');
    } else if (mode === 'career_guide') {
      c.intellect = clamp(c.intellect + 3, 0, 96); c.bond = clamp(c.bond + 7, 0, 100);
      c.careerBonus = Math.min(1.5, +((c.careerBonus || 1) + 0.08).toFixed(2));
      c.direction = '目标清晰';
      c.careerGuideCount = (c.careerGuideCount || 0) + 1;
      let salaryMsg = '少走十年弯路！';
      if (c.annualIncome > 0 && c.careerGuideCount <= 3) {
        c.annualIncome = Math.min(3000000, roundInt(c.annualIncome * 1.06));
        salaryMsg = `职场跃升，年入涨至 ${fmtMoneyShort(c.annualIncome)}！`;
      }
      applyStatDelta(state, { eq: 1, mood: 4, energy: -2 });
      showToast(`为 ${c.name} 剖析升学择业与行业赛道（精力-1点），${salaryMsg}`, 'success');
    } else {
      c.bond = clamp(c.bond + 6, 0, 100); c.happiness = clamp(c.happiness + 3, 0, 100);
      if (c.age <= 18) c.intellect = clamp(c.intellect + 3, 0, 96);
      c.direction = '自律上进';
      applyStatDelta(state, { mood: 3, energy: -2 });
      showToast(`陪伴辅导 ${c.name} 立规矩抓学业（精力-1点），方向转为「自律上进」！`, 'success');
    }
    autoSave(state); render();
  }
  function helpChildHouse(childId) {
    const c = state.children.find(x => x.id === childId);
    if (!c || c.helpedHouse) return;
    const amt = roundInt(350000 * state.city.houseMult * 0.75);
    if (state.finance.cash < amt) return showToast(`资助首付需 ${fmtMoney(amt)}`, 'error');
    state.finance.cash -= amt; c.helpedHouse = true; c.bond = clamp(c.bond + 18, 0, 100); c.happiness = clamp(c.happiness + 15, 0, 100);
    addLog(state, '代际托举', `资助${c.name}婚房首付 ${fmtMoney(amt)}`, '孩子感动不已，承诺晚年好好孝敬你！');
    showToast(`已资助 ${c.name} 置业安家！`, 'success'); autoSave(state); render();
  }

  // =========================================================================
  // 10. 多槽位存档/读档、存档码同步、JSON备份、荣誉殿堂
  // =========================================================================
  function stripForSave(s) {
    const { currentEvent, ...rest } = s;
    return rest;
  }

  function hydrateLoadedState(raw) {
    const s = ensureV22State(raw);
    if (!s.flags) s.flags = {};
    ensureYearLedger(s);
    if (s.phase === 'playing') s.currentEvent = buildQuarterEvent(s);
    return s;
  }

  function autoSave(s) {
    try { localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(stripForSave(s))); } catch (_) {}
  }

  function loadAutoSave() {
    try {
      const raw = localStorage.getItem(AUTO_SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function getSaveSlots() {
    try {
      const raw = localStorage.getItem(SLOTS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.from({ length: MAX_SLOTS }, (_, i) => arr[i] || null);
    } catch (_) {
      return Array.from({ length: MAX_SLOTS }, () => null);
    }
  }

  function writeSaveSlots(slots) {
    try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)); } catch (_) {}
  }

  function saveToSlot(slotIdx) {
    if (!state) return showToast('请先开始一局人生后再存档', 'warning');
    const noteEl = document.getElementById('save-note-input');
    const note = (noteEl && noteEl.value.trim()) ? noteEl.value.trim().slice(0, 22) : `${state.age}岁${SEASON_TAG[state.quarter]} · ${getLifeStageLabel(state)}`;
    const slots = getSaveSlots();
    slots[slotIdx] = {
      note,
      savedAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      summary: { name: state.name, age: state.age, quarter: state.quarter, netWorth: calcNetWorth(state), stage: getLifeStageLabel(state) },
      data: stripForSave(state)
    };
    writeSaveSlots(slots);
    showToast(`💾 已保存至存档槽 ${slotIdx + 1}（${note}）`, 'success');
    openSaveModal();
  }

  function loadFromSlot(slotIdx) {
    const slots = getSaveSlots();
    const slot = slots[slotIdx];
    if (!slot || !slot.data) return showToast('该槽位为空', 'warning');
    state = hydrateLoadedState(JSON.parse(JSON.stringify(slot.data)));
    autoSave(state);
    closeModal();
    showToast(`📂 已读取存档：${slot.note}`, 'success');
    render();
  }

  function deleteSlot(slotIdx) {
    const slots = getSaveSlots();
    slots[slotIdx] = null;
    writeSaveSlots(slots);
    showToast(`已清空存档槽 ${slotIdx + 1}`, 'warning');
    openSaveModal();
  }

  function copySaveCode() {
    if (!state) return showToast('当前无进行中的人生可导出', 'warning');
    const code = encodeSaveCode(stripForSave(state));
    const box = document.getElementById('save-code-box');
    if (box) box.value = code;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => showToast('✅ 存档码已复制！发到微信/备忘录即可换手机读档', 'success')).catch(() => showToast('已生成存档码，请长按全选复制', 'primary'));
    } else {
      showToast('已生成存档码，请长按全选复制', 'primary');
    }
  }

  function importSaveCode() {
    const box = document.getElementById('save-code-box');
    if (!box || !box.value.trim()) return showToast('请先粘贴存档码', 'warning');
    try {
      const parsed = decodeSaveCode(box.value);
      state = hydrateLoadedState(parsed);
      autoSave(state);
      closeModal();
      showToast(`🎉 存档码导入成功：${state.name}（${state.age}岁）！`, 'success');
      render();
    } catch (e) {
      showToast('存档码无效或损坏，请确认完整复制', 'error');
    }
  }

  function exportJsonFile() {
    if (!state) return showToast('当前无进行中的人生可导出', 'warning');
    const blob = new Blob([JSON.stringify(stripForSave(state), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `人间百年_${state.name}_${state.age}岁.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('📥 存档文件已开始下载', 'success');
  }

  function importJsonFile(fileInput) {
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed.age !== 'number' || !parsed.finance) throw new Error('bad');
        state = hydrateLoadedState(parsed);
        autoSave(state);
        closeModal();
        showToast(`🎉 成功恢复存档：${state.name}（${state.age}岁）！`, 'success');
        render();
      } catch (_) {
        showToast('JSON 存档文件格式不正确', 'error');
      }
    };
    reader.readAsText(file);
  }

  function evaluateLife(s) {
    const nw = Math.max(calcNetWorth(s), s.flags.peakNetWorth);
    const wealthScore = clamp(Math.log10(Math.max(10000, nw)) * 1.15 - 3.5, 0, 3.2);
    const ageScore = clamp((s.age / 100) * 2.2, 0, 2.2);
    const eduCareerScore = clamp(s.education.degreeRank * 0.12 + s.career.level * 0.16 + (s.achievements.includes('ipo_king') ? 0.8 : 0), 0, 1.8);
    const familyScore = clamp((s.romance.marriedQuarters >= 40 ? 0.8 : 0.2) + Math.min(0.8, s.children.length * 0.35) + (s.children.some(c => c.hasGrandchild) ? 0.3 : 0), 0, 1.6);
    const happyScore = clamp((s.stats.mood / 100) * 1.2, 0, 1.2);
    const total = clamp(+(wealthScore + ageScore + eduCareerScore + familyScore + happyScore).toFixed(1), 2.5, 10.0);

    let title = '平凡烟火人';
    let jrComment = '“兄弟你这辈子稳稳当当，虽没大富大贵，但三餐四季平平安安，已经是90%JR羡慕的普通幸福了！”';
    if (nw >= 1e8 && s.age >= 75) {
      title = '时代巨擘·商业传奇';
      jrComment = '“好家伙，开局不管给啥牌都被你打成王炸！身家过亿还长命百岁，建议直接出书《我的百岁封神之路》！”';
    } else if (s.origin.key === 'poor' && nw >= 1e7) {
      title = '寒门逆袭·一代枭雄';
      jrComment = '“真正的爽文主角！寒门起步硬靠自己干到千万身家，这波操作给满分，妥妥步行街励志标杆！”';
    } else if (s.education.degreeRank >= 10 && s.career.trackId === 'research') {
      title = '国之栋梁·学术宗师';
      jrComment = '“十年寒窗到顶刊教授，既有风骨又有体面，这辈子活得通透又受人敬仰，respect！”';
    } else if (s.age >= 95) {
      title = '世纪人瑞·笑看风云';
      jrComment = '“活满一个世纪！见证了多少经济周期起伏，你就是行走的活历史，顶级养生大师！”';
    } else if (s.romance.marriedQuarters >= 120 && s.children.length >= 1) {
      title = '人间清醒·岁月静好';
      jrComment = '“金婚相伴、儿孙绕膝、养老金稳稳到账，这才是真实人生的最高配答案！”';
    } else if (s.age < 50) {
      title = '英年早逝·壮志未酬';
      jrComment = '“哥们太拼了，钱没花完人先下线了！下辈子记得多体检少熬夜，身体才是1！”';
    }
    return { score: total, title, jrComment, peakNW: nw };
  }

  function getHallOfFame() {
    try { const raw = localStorage.getItem(HOF_KEY); return raw ? JSON.parse(raw) : []; } catch (_) { return []; }
  }
  function saveToHallOfFame(s) {
    const ev = evaluateLife(s);
    const list = getHallOfFame();
    list.unshift({ id: uid(), name: s.name, origin: `${s.city.name}·${s.origin.label}`, age: s.age, score: ev.score, title: ev.title, peakNW: ev.peakNW, edu: s.education.level, career: s.career.title, children: s.children.length });
    if (list.length > 20) list.length = 20;
    try { localStorage.setItem(HOF_KEY, JSON.stringify(list)); } catch (_) {}
  }

  // =========================================================================
  // 11. Toast、迷你折线与 Canvas 图表
  // =========================================================================
  function showToast(msg, tone = 'primary') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    const colorMap = { success: 'var(--success)', error: 'var(--error)', warning: 'var(--warning)', primary: 'var(--primary)' };
    el.className = 'toast-item';
    el.style.color = colorMap[tone] || 'var(--fg)';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, 2500);
  }

  function sparklineSvg(values, positive, w = 92, h = 30) {
    if (!values || values.length < 2) return '';
    const pad = 3;
    const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
    const coords = values.map((v, i) => [
      +(pad + (i / (values.length - 1)) * (w - pad * 2)).toFixed(1),
      +(h - pad - ((v - min) / span) * (h - pad * 2)).toFixed(1)
    ]);
    const pts = coords.map(c => `${c[0]},${c[1]}`).join(' ');
    const areaPts = `${coords[0][0]},${h} ${pts} ${coords[coords.length - 1][0]},${h}`;
    const last = coords[coords.length - 1];
    const stroke = positive ? 'var(--error)' : 'var(--success)';
    const fill = positive ? 'var(--error-soft)' : 'var(--success-soft)';
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="shrink-0"><polygon fill="${fill}" points="${areaPts}"/><polyline fill="none" stroke="${stroke}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/><circle cx="${last[0]}" cy="${last[1]}" r="2.4" fill="${stroke}"/></svg>`;
  }

  function drawAssetDetailChart(values, positive, avgCost = 0, decimals = 2) {
    const canvas = document.getElementById('asset-detail-chart');
    if (!canvas || !values || values.length < 2) return;
    const cs = getComputedStyle(document.documentElement);
    const muted = cs.getPropertyValue('--muted').trim() || '#666';
    const border = cs.getPropertyValue('--border').trim() || '#ddd';
    const col = positive ? (cs.getPropertyValue('--error').trim() || '#c43131') : (cs.getPropertyValue('--success').trim() || '#157a4c');
    const primary = cs.getPropertyValue('--primary').trim() || '#1f4e79';
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(280, canvas.getBoundingClientRect().width || 520);
    const H = 190;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
    const padL = 56, padR = 16, padT = 16, padB = 24, cw = W - padL - padR, ch = H - padT - padB;
    const allV = avgCost > 0 ? values.concat([avgCost]) : values;
    const minV = Math.min(...allV) * 0.97, maxV = Math.max(...allV) * 1.03, span = maxV - minV || 1;
    ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.font = '11px sans-serif'; ctx.fillStyle = muted; ctx.textAlign = 'right';
    for (let i = 0; i <= 3; i++) {
      const y = padT + (i / 3) * ch;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText((maxV - (i / 3) * span).toFixed(decimals), padL - 6, y + 4);
    }
    if (avgCost > 0) {
      const cy = padT + ch - ((avgCost - minV) / span) * ch;
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = primary; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(W - padR, cy); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = primary; ctx.textAlign = 'left';
      ctx.fillText(`持仓均价 ${avgCost.toFixed(decimals)}`, padL + 6, Math.max(padT + 11, cy - 4));
    }
    ctx.beginPath();
    values.forEach((v, idx) => {
      const x = padL + (idx / (values.length - 1)) * cw;
      const y = padT + ch - ((v - minV) / span) * ch;
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.lineTo(padL + cw, padT + ch); ctx.lineTo(padL, padT + ch); ctx.closePath();
    ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }

  function drawCharts() {
    if (!state) return;
    const cs = getComputedStyle(document.documentElement);
    const fg = cs.getPropertyValue('--fg').trim() || '#222';
    const muted = cs.getPropertyValue('--muted').trim() || '#666';
    const border = cs.getPropertyValue('--border').trim() || '#ddd';
    const primary = cs.getPropertyValue('--primary').trim() || '#1f4e79';
    const chart2 = cs.getPropertyValue('--chart-2').trim() || '#157a4c';

    const wCanvas = document.getElementById('wealth-chart');
    if (wCanvas && state.yearlyHistory.length >= 1) {
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(260, (wCanvas.getBoundingClientRect().width) || 460);
      const H = 200;
      wCanvas.width = W * dpr; wCanvas.height = H * dpr;
      const ctx = wCanvas.getContext('2d');
      ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
      const data = state.yearlyHistory;
      const padL = 54, padR = 16, padT = 18, padB = 28, cw = W - padL - padR, ch = H - padT - padB;
      const vals = data.map(d => d.netWorth);
      const minV = Math.min(0, ...vals), maxV = Math.max(10000, ...vals), span = maxV - minV || 1;

      ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.font = '12px sans-serif'; ctx.fillStyle = muted; ctx.textAlign = 'right';
      for (let i = 0; i <= 3; i++) {
        const y = padT + (i / 3) * ch;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillText(fmtMoneyShort(maxV - (i / 3) * span), padL - 6, y + 4);
      }
      if (data.length > 1) {
        ctx.beginPath();
        data.forEach((d, idx) => {
          const x = padL + (idx / (data.length - 1)) * cw;
          const y = padT + ch - ((d.netWorth - minV) / span) * ch;
          if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = primary; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.lineTo(padL + cw, padT + ch); ctx.lineTo(padL, padT + ch); ctx.closePath();
        ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = primary; ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = muted; ctx.textAlign = 'center';
      const step = Math.max(1, Math.floor(data.length / 5));
      for (let i = 0; i < data.length; i += step) {
        const x = padL + (data.length > 1 ? (i / (data.length - 1)) * cw : cw / 2);
        ctx.fillText(`${data[i].age}岁`, x, H - 8);
      }
      if (data.length > 1) ctx.fillText(`${data[data.length - 1].age}岁`, padL + cw, H - 8);
    }

    const rCanvas = document.getElementById('radar-chart');
    if (rCanvas) {
      const dpr = window.devicePixelRatio || 1;
      const W = 230, H = 200;
      rCanvas.width = W * dpr; rCanvas.height = H * dpr;
      const ctx = rCanvas.getContext('2d');
      ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2 + 6, radius = 64;
      const dims = [{ k: 'health', label: '健康' }, { k: 'intellect', label: '智力' }, { k: 'eq', label: '情商' }, { k: 'charm', label: '魅力' }, { k: 'mood', label: '心态' }];
      ctx.strokeStyle = border; ctx.lineWidth = 1;
      for (let ring = 1; ring <= 4; ring++) {
        const r = (radius * ring) / 4;
        ctx.beginPath();
        dims.forEach((_, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath(); ctx.stroke();
      }
      ctx.beginPath();
      dims.forEach((d, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; const v = clamp(state.stats[d.k] || 0, 0, 100) / 100; const x = cx + Math.cos(a) * radius * v, y = cy + Math.sin(a) * radius * v; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath();
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = chart2; ctx.fill(); ctx.restore();
      ctx.strokeStyle = chart2; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = fg; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
      dims.forEach((d, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; ctx.fillText(`${d.label} ${state.stats[d.k]}`, cx + Math.cos(a) * (radius + 22), cy + Math.sin(a) * (radius + 17) + 4); });
    }
  }

  // =========================================================================
  // 12. 页面渲染（开局双模式 / 主界面+手机底栏 / 6大面板 / 存取档弹窗 / 终局）
  // =========================================================================
  function render() {
    const app = document.getElementById('app');
    const mNav = document.getElementById('mobile-nav-root');
    if (!app) return;
    if (!state || state.phase === 'start') {
      app.innerHTML = renderStartScreen();
      if (mNav) mNav.innerHTML = '';
      return;
    }
    if (state.phase === 'dead') {
      app.innerHTML = renderDeathScreen();
      if (mNav) mNav.innerHTML = '';
      requestAnimationFrame(drawCharts);
      return;
    }
    app.innerHTML = renderGameShell();
    if (mNav) mNav.innerHTML = renderMobileBottomNav();
    if (state.tab === 'chronicle' && (state.chronicleSubTab || 'logs') === 'charts') requestAnimationFrame(drawCharts);
  }

  function renderStartScreen() {
    if (!draftBirth) draftBirth = generateDraftBirth();
    const d = draftBirth;
    const saved = loadAutoSave();
    const hof = getHallOfFame();
    const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';

    return `
      <div style="max-width:760px;margin:0 auto;" class="space-y-4 fade-in">
        <div class="flex items-center justify-between gap-2">
          <span class="badge badge-primary">0 — 100 岁 · 四季推进 · ${APP_VERSION} 免VPN版</span>
          <div class="flex gap-2">
            <button onclick="window.LIFE.openSaveModal()" class="btn btn-ghost btn-sm">💾 读档/存档码</button>
            <button onclick="window.LIFE.toggleTheme()" class="btn btn-ghost btn-sm">${isDark ? '☀️ 日间' : '🌙 护眼'}</button>
          </div>
        </div>

        <div class="text-center space-y-2" style="padding:4px 0 6px;">
          <h1 class="text-3xl font-extrabold" style="margin:0;letter-spacing:2px;">人间百年</h1>
          <p class="text-sm muted leading-relaxed" style="margin:0 auto;max-width:560px;">
            从出生到百岁，按春夏秋冬逐季抉择。体验幼儿园、中高考、硕博科研、职场创业、股海沉浮、房产车产、相亲成家到育儿养老的完整人间。
          </p>
        </div>

        ${saved && saved.phase === 'playing' ? `
          <div class="card p-3 flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs">
              <strong>发现自动存档：</strong>
              <span class="muted">${escapeHtml(saved.name)} · ${saved.age}岁 ${QUARTERS[saved.quarter]} · 净资产 ${fmtMoney(calcNetWorth(saved))}</span>
            </div>
            <button onclick="window.LIFE.resumeSave()" class="btn btn-primary btn-sm">继续该世人生</button>
          </div>
        ` : ''}

        <div class="card p-4 space-y-4">
          <!-- 开局模式切换：随机投胎 vs 自由定制 -->
          <div class="flex flex-wrap items-center justify-between gap-2 divider-b">
            <div class="flex gap-2">
              <button onclick="window.LIFE.setBirthMode('random')" class="btn btn-sm ${birthMode === 'random' ? 'btn-primary' : 'btn-ghost'}">🎲 随机投胎抽签</button>
              <button onclick="window.LIFE.setBirthMode('custom')" class="btn btn-sm ${birthMode === 'custom' ? 'btn-primary' : 'btn-ghost'}">🎛️ 自由定制开局</button>
            </div>
            ${birthMode === 'random' ? `<button onclick="window.LIFE.rerollBirth()" class="btn btn-ghost btn-sm">🔄 重新投胎 (第${rerollCount + 1}签)</button>` : `<span class="text-xs text-primary font-semibold">全要素自由组合</span>`}
          </div>

          <div class="grid grid-auto-3 gap-3">
            <div>
              <label class="text-xs muted" style="display:block;margin-bottom:4px;">你的姓名</label>
              <input id="birth-name" class="input" value="${escapeHtml(d.name)}" maxlength="10" onchange="window.LIFE.updateDraftName(this.value)" />
            </div>
            <div>
              <label class="text-xs muted" style="display:block;margin-bottom:4px;">性别</label>
              <div class="grid grid-2 gap-2">
                <button onclick="window.LIFE.updateDraftGender('男')" class="btn ${d.gender === '男' ? 'btn-primary' : 'btn-ghost'}">男</button>
                <button onclick="window.LIFE.updateDraftGender('女')" class="btn ${d.gender === '女' ? 'btn-primary' : 'btn-ghost'}">女</button>
              </div>
            </div>
            <div>
              <label class="text-xs muted" style="display:block;margin-bottom:4px;">出生年代与城市</label>
              <div class="subtle-box px-3 py-2 flex items-center justify-between text-sm tabular">
                <span>${d.birthYear}年</span>
                <strong class="text-primary">${d.city.name}</strong>
              </div>
            </div>
          </div>

          ${birthMode === 'custom' ? `
            <!-- 自由定制区 -->
            <div class="space-y-3 subtle-box p-3">
              <div>
                <div class="text-xs font-semibold mb-2">1. 自选出生城市层级</div>
                <div class="chip-grid">
                  ${CITY_TIERS.map(c => `<button onclick="window.LIFE.pickCustomCity('${c.key}')" class="chip ${d.city.key === c.key ? 'selected' : ''}">${c.name}</button>`).join('')}
                </div>
              </div>
              <div>
                <div class="text-xs font-semibold mb-2">2. 自选原生家庭背景</div>
                <div class="chip-grid">
                  ${FAMILY_ORIGINS.map(o => `<button onclick="window.LIFE.pickCustomOrigin('${o.key}')" class="chip ${d.origin.key === o.key ? 'selected' : ''}">${o.label}（${o.badge}）</button>`).join('')}
                </div>
              </div>
              <div>
                <div class="text-xs font-semibold mb-2">3. 任选 2 项先天特质（已选 ${d.talents.length}/2）</div>
                <div class="chip-grid">
                  ${TALENTS.map(t => {
                    const sel = d.talents.some(x => x.id === t.id);
                    return `<button onclick="window.LIFE.toggleCustomTalent('${t.id}')" class="chip ${sel ? 'selected' : ''}" title="${t.desc}">[${t.rarity}] ${t.name}</button>`;
                  }).join('')}
                </div>
              </div>
              <div>
                <div class="text-xs font-semibold mb-2">4. 自由微调初始五维（20 ~ 68，成长空间留给后天）</div>
                <div class="grid grid-auto-2 gap-2">
                  ${[['health', '健康'], ['intellect', '智力'], ['eq', '情商'], ['charm', '魅力'], ['mood', '心态']].map(([k, lbl]) => `
                    <div class="flex items-center gap-2 text-xs">
                      <span style="width:36px;">${lbl}</span>
                      <input type="range" min="20" max="68" value="${d.stats[k]}" class="range-input flex-1" oninput="window.LIFE.setCustomStat('${k}', this.value)" />
                      <strong class="tabular" style="width:26px;text-align:right;">${d.stats[k]}</strong>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          ` : ''}

          <!-- 出身预览卡 -->
          <div class="grid grid-auto-2 gap-3">
            <div class="subtle-box p-3 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs muted">原生家庭阶层</span>
                <span class="badge ${d.origin.key === 'tycoon' ? 'badge-warning' : (d.origin.key === 'poor' ? 'badge-muted' : 'badge-primary')}">${d.origin.label} · ${d.origin.badge}</span>
              </div>
              <p class="text-xs muted leading-relaxed" style="margin:0;">${d.origin.desc}</p>
              <div class="grid grid-2 gap-1.5 text-xs">
                <div class="subtle-box px-2 py-1.5" style="background:var(--card);">
                  <div><span class="muted">父亲：</span><strong>${d.fatherJob}</strong></div>
                  <div class="mt-0.5 flex flex-wrap items-center gap-1">
                    ${d.fatherTrait ? `<span class="badge badge-muted" style="font-size:10px;padding:0 5px;">${d.fatherTrait.name}</span>` : ''}
                    <span class="muted tabular">年入约 ${fmtMoneyShort(d.fatherAnnualIncome || roundInt(d.familyAnnualIncome * 0.5))}</span>
                  </div>
                </div>
                <div class="subtle-box px-2 py-1.5" style="background:var(--card);">
                  <div><span class="muted">母亲：</span><strong>${d.motherJob}</strong></div>
                  <div class="mt-0.5 flex flex-wrap items-center gap-1">
                    ${d.motherTrait ? `<span class="badge badge-muted" style="font-size:10px;padding:0 5px;">${d.motherTrait.name}</span>` : ''}
                    <span class="muted tabular">年入约 ${fmtMoneyShort(d.motherAnnualIncome || roundInt(d.familyAnnualIncome * 0.5))}</span>
                  </div>
                </div>
              </div>
              <div class="divider-t flex flex-wrap items-center justify-between gap-2 text-xs" style="padding-top:6px;">
                <span class="tabular"><span class="muted">家庭合计年入：</span><strong>${fmtMoneyShort(d.familyAnnualIncome)}</strong></span>
                <span class="muted">🏦 家庭资产：<strong>🔒 成长后洞察或看父母透露</strong></span>
              </div>
              ${d.parentingStyle ? `
                <div class="divider-t text-xs" style="padding-top:6px;">
                  <span class="badge badge-primary" style="font-size:10.5px;">教养：${d.parentingStyle.name}</span>
                  <span class="muted" style="margin-left:4px;">${d.parentingStyle.desc}</span>
                </div>
              ` : ''}
            </div>

            <div class="subtle-box p-3 space-y-2">
              <div class="text-xs muted">先天特质与初始五维</div>
              <div class="space-y-1">
                ${d.talents.map(t => `
                  <div class="text-xs">
                    <span class="badge ${t.rarity === 'SSR' ? 'badge-warning' : (t.rarity === 'SR' ? 'badge-primary' : 'badge-muted')}">[${t.rarity}] ${t.name}</span>
                    <span class="muted" style="margin-left:4px;">${t.desc}</span>
                  </div>
                `).join('')}
              </div>
              <div class="grid grid-5 gap-1 text-center mt-2">
                ${[['健康', d.stats.health], ['智力', d.stats.intellect], ['情商', d.stats.eq], ['魅力', d.stats.charm], ['心态', d.stats.mood]].map(([k, v]) => `
                  <div class="card" style="padding:6px 2px;border-radius:9px;">
                    <div class="text-xs muted">${k}</div>
                    <div class="text-sm font-bold tabular">${v}</div>
                  </div>
                `).join('')}
              </div>
              <div class="flex flex-wrap gap-2 text-xs muted mt-2">
                <span>📏 身高基因潜力 <strong style="color:var(--fg)">~${d.adultHeightPot || 172}cm</strong></span>
                <span>✨ 初始颜值底子 <strong class="text-primary">${d.baseLooks || 68}</strong></span>
              </div>
            </div>
          </div>

          <button onclick="window.LIFE.startNewGame()" class="btn btn-primary btn-lg w-full">
            👶 出生降临 · 开启我的人间百年
          </button>
        </div>

        ${hof.length > 0 ? `
          <div class="card p-4 space-y-2">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold" style="margin:0;">🏆 往世荣誉殿堂</h3>
              <span class="text-xs muted">共 ${hof.length} 世</span>
            </div>
            <div class="grid grid-auto-2 gap-2">
              ${hof.slice(0, 4).map(r => `
                <div class="subtle-box p-3 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-bold truncate">${escapeHtml(r.name)} · <span class="text-primary">${r.title}</span></div>
                    <div class="muted truncate">${r.origin} · ${r.age}岁 · 峰值${fmtMoney(r.peakNW)}</div>
                  </div>
                  <div class="text-base font-extrabold tabular text-primary shrink-0">${r.score}分</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function getNavTabs(s) {
    ensureV22State(s);
    const eLeft = s.daily ? s.daily.energy : 0;
    return [
      { id: 'main', label: '本季', full: '本季抉择', icon: '🧭', badge: '' },
      { id: 'finance', label: '投资', full: '投资与创业', icon: '📈', badge: (s.finance.ventures.length + s.finance.entities.length) || '' },
      { id: 'shop', label: '生活', full: '生活·彩票·房车', icon: '🛍️', badge: eLeft > 0 ? `⚡${eLeft}` : (s.assets.houses.length || '') },
      { id: 'family', label: '伴侣', full: '伴侣与家庭', icon: '❤️', badge: s.romance.status === 'married' ? '婚' : (s.romance.status === 'dating' ? '恋' : '') },
      { id: 'children', label: '子女', full: '子女成长', icon: '👶', badge: s.children.length || '' },
      { id: 'chronicle', label: '档案', full: '履历与成就', icon: '📜', badge: s.achievements.length || '' }
    ];
  }

  function renderMobileBottomNav() {
    const s = state;
    const tabs = getNavTabs(s);
    return `
      <nav class="mobile-nav" aria-label="主导航">
        ${tabs.map(t => `
          <button onclick="window.LIFE.setTab('${t.id}')" class="mnav-btn ${s.tab === t.id ? 'active' : ''}">
            <span class="mnav-ico">${t.icon}</span>
            <span>${t.label}</span>
            ${t.badge ? `<span class="mnav-dot">${t.badge}</span>` : ''}
          </button>
        `).join('')}
      </nav>
    `;
  }

  function renderDeltaPill(val, opts = {}) {
    if (!val || Math.abs(val) < (opts.min || 0.05)) return '';
    const isMoney = opts.money;
    const invert = opts.invert; // e.g. debt increase is bad, decrease is good
    const neutral = opts.neutral; // e.g. weight
    const pos = val > 0;
    const cls = neutral ? 'neu' : ((pos !== Boolean(invert)) ? 'pos' : 'neg');
    const txt = isMoney
      ? `${pos ? '+' : '-'}${fmtMoneyShort(Math.abs(val))}`
      : `${pos ? '+' : ''}${opts.fixed ? val.toFixed(1) : val}${opts.unit || ''}`;
    return `<span class="delta-pill ${cls} tabular">${txt}</span>`;
  }

  function renderTopStageStrip(s) {
    const fb = s.flags.lastQuarterFeedback;
    const yr = s.flags.lastYearReport || null;
    const ld = (s.flags && s.flags.lastDelta) || null;

    const deltaChips = [];
    if (ld) {
      if (ld.cash) deltaChips.push(['现金', ld.cash, { money: true }]);
      if (ld.netWorth && ld.netWorth !== ld.cash) deltaChips.push(['净资产', ld.netWorth, { money: true }]);
      if (ld.debt) deltaChips.push(['负债', ld.debt, { money: true, invert: true }]);
      if (ld.height) deltaChips.push(['身高', ld.height, { fixed: true, unit: 'cm' }]);
      if (ld.weight) deltaChips.push(['体重', ld.weight, { fixed: true, unit: 'kg', neutral: true }]);
      if (ld.looks) deltaChips.push(['颜值', ld.looks, {}]);
      if (ld.fitScore) deltaChips.push(['体能', ld.fitScore, {}]);
      if (ld.health) deltaChips.push(['健康', ld.health, {}]);
      if (ld.intellect) deltaChips.push(['智力', ld.intellect, {}]);
      if (ld.eq) deltaChips.push(['情商', ld.eq, {}]);
      if (ld.charm) deltaChips.push(['魅力', ld.charm, {}]);
      if (ld.mood) deltaChips.push(['心态', ld.mood, {}]);
      if (ld.energy) deltaChips.push(['精力', ld.energy, {}]);
    }

    const impactFeed = [];
    if (fb && fb.incident) {
      impactFeed.push({
        badge: fb.incident.good ? '✨ 本季奇遇' : '⚠️ 突发意外',
        tone: fb.incident.good ? 'badge-success' : 'badge-error',
        title: fb.incident.title,
        desc: fb.incident.text,
        meta: fb.incident.impact,
        when: `${fb.age}岁Q${fb.quarter}`
      });
    }
    const recentMajor = s.logs.filter(l => isMajorLog(l) && !(fb && fb.incident && l.title === fb.incident.title)).slice(0, 3);
    for (const lg of recentMajor) {
      if (impactFeed.length >= 2) break;
      const isFam = ['家庭巨变', '亲情', '继承', '伴侣大事', '步入婚姻', '离婚', '喜得贵子', '双胞胎', '子女高考', '子女升学', '子女就业', '生离死别'].includes(lg.tag);
      const isBad = ['突发意外', '意外事故', '危机考验', '财务预警', '离婚', '生离死别'].includes(lg.tag);
      const catTag = isFam ? `🏠 ${lg.tag}` : (['命运拐点', '跨城迁居', '海外留学', '爆红出圈', '幸运大奖'].includes(lg.tag) ? `⚡ ${lg.tag}` : `🌱 ${lg.tag}`);
      impactFeed.push({
        badge: catTag,
        tone: isBad ? 'badge-error' : (isFam ? 'badge-warning' : 'badge-primary'),
        title: lg.title,
        desc: lg.text,
        meta: lg.deltas || '',
        when: `${lg.age}岁Q${lg.quarter}`
      });
    }

    return `
      <!-- v3.2 顶部常驻固定双框位：重点影响/变故成长 + 本阶段数值增减 -->
      <div class="fixed-stage-grid top-stage-strip">
        <!-- 顶部框位 1：重点影响 · 变故与成长 -->
        <div class="subtle-box p-3 space-y-2 text-xs stage-box">
          <div class="flex items-center justify-between gap-2 divider-b">
            <strong>⚡ 重点影响 · 变故与成长</strong>
            <span class="muted">家庭 / 成长 / 意外</span>
          </div>
          ${impactFeed.length > 0 ? `
            <div class="space-y-1.5">
              ${impactFeed.map(it => `
                <div class="stage-item">
                  <div class="flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1 min-w-0">
                      <span class="badge ${it.tone}" style="font-size:10.5px;padding:0 5px;">${escapeHtml(it.badge)}</span>
                      <strong class="truncate">${escapeHtml(it.title)}</strong>
                    </div>
                    <span class="muted tabular shrink-0" style="font-size:10.5px;">${it.when}</span>
                  </div>
                  <div class="muted leading-relaxed" style="font-size:11.5px;">${escapeHtml(it.desc)}${it.meta ? ` <strong style="color:var(--fg);">(${escapeHtml(it.meta)})</strong>` : ''}</div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="stage-item muted leading-relaxed">
              家庭变故、身高/颜值成长、升学晋升、买卖房车、命运拐点与突发意外都会第一时间固定记在这里。
            </div>
          `}
        </div>

        <!-- 顶部框位 2：本阶段数值增减与上季抉择 -->
        <div class="subtle-box p-3 space-y-2 text-xs stage-box">
          <div class="flex items-center justify-between gap-2 divider-b">
            <strong class="text-primary">📊 ${ld && ld.label ? escapeHtml(ld.label) : '本阶段数值增减'}</strong>
            ${yr ? `<button onclick="window.LIFE.openYearSummary()" class="btn btn-ghost btn-sm" style="padding:1px 7px;font-size:11px;">📋 ${yr.age}岁年度总结</button>` : `<span class="muted">${s.age}岁Q${s.quarter}</span>`}
          </div>
          ${deltaChips.length > 0 ? `
            <div class="flex flex-wrap gap-1">
              ${deltaChips.map(([name, val, opt]) => {
                const pos = val > 0;
                const cls = opt.neutral ? 'neu' : ((pos !== Boolean(opt.invert)) ? 'pos' : 'neg');
                const txt = opt.money ? `${pos ? '+' : '-'}${fmtMoneyShort(Math.abs(val))}` : `${pos ? '+' : ''}${opt.fixed ? val.toFixed(1) : val}${opt.unit || ''}`;
                return `<span class="delta-chip ${cls} tabular">${name} ${txt}</span>`;
              }).join('')}
            </div>
          ` : `<div class="muted">做出本季抉择或日常活动后，所有加减变化会立刻标在这里。</div>`}
          ${fb ? `
            <div class="stage-item space-y-1">
              <div class="flex items-center justify-between gap-1">
                <strong class="truncate">上季抉择：${escapeHtml(fb.choiceTitle)}</strong>
                <span class="muted tabular shrink-0">${fb.age}岁Q${fb.quarter}</span>
              </div>
              <div class="muted leading-relaxed" style="font-size:11.5px;">${escapeHtml(fb.resultText)}</div>
              ${(fb.cashflow && fb.cashflow.detail && fb.cashflow.detail.length) ? `
                <div class="flex flex-wrap gap-1 pt-1">
                  ${fb.cashflow.detail.slice(0, 4).map(d => `<span class="badge badge-muted tabular" style="font-size:10.5px;padding:0 5px;">${escapeHtml(d)}</span>`).join('')}
                </div>
              ` : ''}
            </div>
          ` : `
            <div class="stage-item muted">
              初临人间！每次推进季度、健身、买房、炒股或中奖，顶部与此处都会实时标注各项增减。
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderGameShell() {
    const s = state;
    ensureV22State(s);
    const nw = calcNetWorth(s);
    const debt = getTotalDebt(s);
    const cyc = ECONOMY_CYCLES[s.economy];
    const yearNow = s.birthYear + s.age;
    const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
    const tabs = getNavTabs(s);
    const b = s.body;
    const bmi = calcBMI(s);
    const sh = getBodyShape(s);
    const ld = (s.flags && s.flags.lastDelta) || {};
    const hasYearRep = Boolean(s.flags && s.flags.lastYearReport);

    let body = '';
    if (s.tab === 'main') body = renderMainTab();
    else if (s.tab === 'finance') body = renderFinanceTab();
    else if (s.tab === 'shop') body = renderShopTab();
    else if (s.tab === 'family') body = renderFamilyTab();
    else if (s.tab === 'children') body = renderChildrenTab();
    else if (s.tab === 'chronicle') body = renderChronicleTab();

    return `
      <div class="space-y-3">
        <header class="card p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="badge badge-primary tabular" style="font-size:13.5px;padding:4px 10px;">
                ${s.age}岁 · ${QUARTERS[s.quarter]}
              </span>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1">
                  <strong class="text-base">${escapeHtml(s.name)}</strong>
                  <span class="badge badge-muted">${s.city.name}·${s.origin.label}</span>
                  <span class="badge badge-primary">${getLifeStageLabel(s)}</span>
                </div>
                <div class="text-xs muted truncate mt-1">
                  ${yearNow}年 · ${s.education.level}${s.education.major ? `(${s.education.major})` : ''} · ${s.career.hasJob || s.career.isRetired ? s.career.title : s.education.schoolName}${s.career.hasJob && s.career.quarterlySalary > 0 ? ` · 月薪 ${fmtMoneyShort(roundInt(s.career.quarterlySalary / 3))} / 年 ${fmtMoneyShort(s.career.quarterlySalary * 4)}` : ''}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-1 flex-wrap">
              <span class="badge badge-muted" title="${cyc.news}">${cyc.icon} ${cyc.label}</span>
              ${hasYearRep ? `<button onclick="window.LIFE.openYearSummary()" class="btn btn-ghost btn-sm" title="查看上一年年度总结">📋 ${s.flags.lastYearReport.age}岁年报</button>` : ''}
              <button onclick="window.LIFE.openSaveModal()" class="btn btn-primary btn-sm">💾 存取档</button>
              <button onclick="window.LIFE.toggleTheme()" class="btn btn-ghost btn-sm" title="切换护眼模式">${isDark ? '☀️' : '🌙'}</button>
              <button onclick="window.LIFE.confirmRestart()" class="btn btn-ghost btn-sm">重开</button>
            </div>
          </div>

          ${s.lifeStatus ? `
            <div class="status-banner tone-${s.lifeStatus.tone}">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <div class="flex items-center gap-1.5">
                  <span style="font-size:16px;">${s.lifeStatus.icon}</span>
                  <strong class="text-sm">当前状态：${escapeHtml(s.lifeStatus.label)} · ${escapeHtml(s.lifeStatus.subTag)}</strong>
                </div>
                <div class="flex flex-wrap items-center gap-1">
                  <span class="badge ${s.daily && s.daily.energy > 0 ? 'badge-primary' : 'badge-warning'}">⚡ 本季精力 ${s.daily ? s.daily.energy : 0}/${s.daily ? s.daily.maxEnergy : 6}（总6·状态占${s.daily ? s.daily.busyAP : 0}）</span>
                  <span class="badge ${s.lifeStatus.tone}">⏱ ${escapeHtml(s.lifeStatus.durationText || '持续中')}</span>
                  <span class="badge badge-muted">${escapeHtml(s.lifeStatus.effectTag || '')}</span>
                </div>
              </div>
              <div class="text-xs muted mt-1">${escapeHtml(s.lifeStatus.desc)}</div>
            </div>
          ` : ''}

          <div class="grid grid-header-stats gap-3 divider-t">
            <div class="grid grid-3 gap-2">
              <div class="subtle-box px-3 py-2">
                <div class="flex items-center justify-between gap-1 text-xs">
                  <span class="muted">可用现金</span>
                  ${renderDeltaPill(ld.cash, { money: true, min: 1 })}
                </div>
                <div class="text-sm font-bold tabular ${s.finance.cash < 0 ? 'text-error' : ''}">${fmtMoney(s.finance.cash)}</div>
              </div>
              <div class="subtle-box px-3 py-2">
                <div class="flex items-center justify-between gap-1 text-xs">
                  <span class="muted">总净资产</span>
                  ${renderDeltaPill(ld.netWorth, { money: true, min: 1 })}
                </div>
                <div class="text-sm font-bold tabular text-primary">${fmtMoney(nw)}</div>
              </div>
              <div class="subtle-box px-3 py-2">
                <div class="flex items-center justify-between gap-1 text-xs">
                  <span class="muted">当前负债</span>
                  ${renderDeltaPill(ld.debt, { money: true, invert: true, min: 1 })}
                </div>
                <div class="text-sm font-bold tabular ${debt > 0 ? 'text-warning' : 'muted'}">${fmtMoney(debt)}</div>
              </div>
            </div>

            <div class="grid grid-6 gap-1">
              ${[
                ['健康', s.stats.health, ld.health, s.stats.health <= 25 ? 'var(--error)' : 'var(--success)'],
                ['智力', s.stats.intellect, ld.intellect, 'var(--primary)'],
                ['情商', s.stats.eq, ld.eq, 'var(--chart-3)'],
                ['魅力', s.stats.charm, ld.charm, 'var(--chart-4)'],
                ['心态', s.stats.mood, ld.mood, s.stats.mood <= 25 ? 'var(--error)' : 'var(--chart-2)'],
                ['精力', s.stats.energy, ld.energy, s.stats.energy <= 25 ? 'var(--error)' : (s.stats.energy <= 45 ? 'var(--warning)' : '#f59e0b')]
              ].map(([lbl, val, dv, col]) => `
                <div class="subtle-box" style="padding:5px 6px;">
                  <div class="flex items-center justify-between gap-1 text-xs">
                    <span class="muted">${lbl}</span>
                    <span class="flex items-center gap-1 tabular">
                      <strong>${val}</strong>
                      ${renderDeltaPill(dv, { min: 1 })}
                    </span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${clamp(val, 0, 100)}%;background:${col};"></div></div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- v3.1/v5.3 动态身高·体重·BMI体型·颜值·体能·锻炼·饮食状态条 -->
          <div class="body-strip">
            <div class="body-chip tabular">
              <span class="muted">📏 身高</span>
              <span class="flex items-center gap-1">
                <strong>${b.height.toFixed(1)}cm</strong>
                ${renderDeltaPill(ld.height, { fixed: true, min: 0.1 })}
              </span>
            </div>
            <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="去日常休闲健身/煮饭管理身材">
              <span class="muted">⚖️ ${b.weight.toFixed(1)}kg ${renderDeltaPill(ld.weight, { fixed: true, neutral: true, min: 0.1 })}</span>
              <span class="badge ${sh.tone}" style="padding:0 5px;font-size:10.5px;">${sh.label}${s.age >= 16 ? `·${bmi}` : ''}</span>
            </button>
            <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="颜值会随年龄、身材、运动、作息与穿搭动态变化">
              <span class="muted">✨ 颜值</span>
              <span class="flex items-center gap-1">
                <strong style="color:${b.looks >= 80 ? 'var(--error)' : (b.looks >= 62 ? 'var(--primary)' : 'var(--muted)')}">${b.looks}</strong>
                ${renderDeltaPill(ld.looks, { min: 1 })}
              </span>
            </button>
            <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="体能越高越不易发福与衰老">
              <span class="muted">💪 体能</span>
              <span class="flex items-center gap-1">
                <strong class="${b.fitScore >= 65 ? 'text-success' : ''}">${b.fitScore}</strong>
                ${renderDeltaPill(ld.fitScore, { min: 1 })}
              </span>
            </button>
            <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="锻炼度直接影响生病概率与寿命长短">
              <span class="muted">🏃 锻炼</span>
              <strong class="${(b.exercise ?? 50) >= 70 ? 'text-success' : ((b.exercise ?? 50) < 35 ? 'text-error' : '')}">${b.exercise ?? 50}</strong>
            </button>
            <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="饮食健康度直接影响慢病风险与寿命长短">
              <span class="muted">🥗 饮食</span>
              <strong class="${(b.diet ?? 60) >= 70 ? 'text-success' : ((b.diet ?? 60) < 35 ? 'text-error' : '')}">${b.diet ?? 60}</strong>
            </button>
            ${s.age >= 24 ? (() => {
              const hs = getHairStatus(s);
              return `
                <button onclick="window.LIFE.jumpTo('shop','daily')" class="body-chip tabular" style="cursor:pointer;text-align:left;" title="发量影响颜值与魅力，可去生活页提前预防/治疗/植发/戴假发">
                  <span class="muted">💇 发量 ${hs.hair}</span>
                  <span class="badge ${hs.tone}" style="padding:0 5px;font-size:10.5px;">${hs.label}</span>
                </button>
              `;
            })() : ''}
          </div>

          <!-- 桌面端顶部标签 -->
          <div class="desktop-tabs">
            ${tabs.map(t => `
              <button onclick="window.LIFE.setTab('${t.id}')" class="dtab ${s.tab === t.id ? 'active' : ''}">
                <span>${t.icon}</span><span>${t.full}</span>
                ${t.badge ? `<span class="badge badge-muted" style="padding:0 6px;">${t.badge}</span>` : ''}
              </button>
            `).join('')}
          </div>
        </header>

        <main id="main-content" class="space-y-4">
          ${body}
          ${s.tab === 'main' ? renderTopStageStrip(s) : ''}
        </main>
      </div>
    `;
  }

  function buildKeyAffairs(s) {
    ensureV22State(s);
    const items = [];
    const sh = getBodyShape(s);
    const eLeft = s.daily ? s.daily.energy : 0;

    // 未满18岁专属重要事务：严格按真实年龄分阶段（18岁前无彩票，0-2岁无个人理财）
    if (s.age < 3) {
      items.push({
        icon: '🍼', title: '婴幼启蒙与成长', desc: `0-2岁·婴幼儿期 · 3岁Q3入幼儿园开启学前阶段`,
        tag: `当前 ${s.age}岁`, tone: 'badge-primary', tab: 'chronicle', sub: 'charts'
      });
      items.push({
        icon: '🎈', title: '亲子日常互动（0岁起可操作）', desc: `晒太阳 / 听绘本 / 亲子早教操 · 父母陪伴免费体验`,
        tag: eLeft > 0 ? `⚡剩${eLeft}点精力` : '下季回满', tone: eLeft > 0 ? 'badge-success' : 'badge-muted', tab: 'shop', sub: 'daily'
      });
      items.push({
        icon: '🏡', title: '原生家庭与家底（父母承担开销）', desc: `${s.city.name}·${s.origin.label} · 家庭资产：${getFamilyAssetDisplay(s).short}`,
        tag: `亲密 ${s.parents.relation}`, tone: 'badge-primary', tab: 'family', sub: ''
      });
      items.push({
        icon: '🗺️', title: '后续阶段解锁时间表', desc: `3岁发零花钱 · 6岁交死党 · 16岁股基/轻创 · 18岁恋爱/买房/购彩`,
        tag: '3岁入园', tone: 'badge-muted', tab: 'chronicle', sub: 'logs'
      });
      return items;
    }

    if (s.age < 18) {
      const nextMile = s.age < 6 ? '6岁幼升小 · 解锁交友' : (s.age < 12 ? '12岁小升初' : (s.age < 15 ? '15岁中考分流' : '18岁高考 · 解锁恋爱/买房/购彩'));
      items.push({
        icon: '🎓', title: `学业与升学（${getLifeStageLabel(s)}）`, desc: `${s.education.level}·${s.education.schoolName} · 下节点：${nextMile}`,
        tag: `智力 ${s.stats.intellect}`, tone: 'badge-primary', tab: 'chronicle', sub: 'charts'
      });
      items.push({
        icon: '🎡', title: `日常生活与成长（${s.age}岁适配）`, desc: `颜值 ${s.body.looks} · ${sh.label} · 按精力从低到高排布`,
        tag: eLeft > 0 ? `⚡剩${eLeft}点精力` : '下季回满', tone: eLeft > 0 ? 'badge-success' : 'badge-muted', tab: 'shop', sub: 'daily'
      });
      items.push({
        icon: s.age >= 16 ? '📈' : '🏦',
        title: s.age >= 16 ? '股基与轻创（16岁已解锁）' : '零花钱储蓄（3岁起发放）',
        desc: s.age >= 16 ? `现金 ${fmtMoneyShort(s.finance.cash)} · 可买股基或16岁草根轻创` : `现金 ${fmtMoneyShort(s.finance.cash)} · 满16岁解锁基金股票与轻创`,
        tag: s.age >= 16 ? '16岁已解锁' : '16岁开股基',
        tone: s.age >= 16 ? 'badge-warning' : 'badge-primary', tab: 'finance', sub: s.age >= 16 ? 'market' : 'bank'
      });
      items.push({
        icon: '👥', title: s.age >= 6 ? '家庭与人际关系表（6岁起解锁）' : '原生家庭与家底',
        desc: `家庭资产：${getFamilyAssetDisplay(s).short} · 可在家庭页洞察或沟通`,
        tag: `父母亲密 ${s.parents.relation}`, tone: 'badge-primary', tab: 'family', sub: ''
      });
      items.push({
        icon: '🔒', title: '成人阶段解锁预告（满18岁）', desc: `满18岁开启：恋爱相亲 / 买房买车 / 职场创业 / 合法购彩`,
        tag: `还差 ${18 - s.age} 年`, tone: 'badge-muted', tab: 'chronicle', sub: 'logs'
      });
      return items;
    }

    // 1. 日常休闲与身材颜值管理（电影/旅游/健身/钓鱼/游戏/游乐场等11大类）
    items.push({
      icon: '🎡', title: '日常休闲与形象',
      desc: `${sh.label} · 颜值${s.body.looks} · 健身/旅游/钓鱼/游乐场`,
      tag: eLeft > 0 ? `⚡剩${eLeft}精力` : '已玩尽兴',
      tone: eLeft > 0 ? 'badge-success' : 'badge-muted',
      tab: 'shop', sub: 'daily'
    });
    // 2. 幸运彩票站（刮刮乐 / 双色球千万头奖 / 赛事竞猜）
    items.push({
      icon: '🎟️', title: '幸运彩票站',
      desc: `头奖池 ${fmtMoneyShort(s.lottery.jackpotPool)} · 双色球/刮刮乐/竞猜`,
      tag: s.lottery.bestWin >= 100000 ? `最高中${fmtMoneyShort(s.lottery.bestWin)}` : '搏千万头奖',
      tone: 'badge-warning', tab: 'shop', sub: 'lottery'
    });
    // 3. 买房置业动态
    const studioDown = roundInt(getHousePrice(s, HOUSE_CATALOG[0]) * 0.3);
    const houseCount = s.assets.houses.length;
    {
      let hStatus = houseCount > 0 ? `名下 ${houseCount} 套 · 估值 ${fmtMoneyShort(getHouseValue(s))}` : '暂未购房（租房中）';
      let hTag = houseCount > 0 ? (getSchoolHouseBonus(s) >= 15 ? '含学区房' : '查看房产') : (s.finance.cash >= studioDown ? '可3成上车!' : `首付需${fmtMoneyShort(studioDown)}`);
      let hTone = (!houseCount && s.finance.cash >= studioDown) || s.economy === 'recession' ? 'badge-warning' : (houseCount > 0 ? 'badge-success' : 'badge-muted');
      if (s.economy === 'recession' && s.finance.cash >= studioDown) hTag = '📉 抄底好时机';
      items.push({ icon: '🏠', title: '买房置业', desc: hStatus, tag: hTag, tone: hTone, tab: 'shop', sub: 'house' });
    }
    // 4. 买车出行动态
    {
      const carCount = s.assets.cars.length;
      const topCar = carCount ? s.assets.cars[carCount - 1].name : '未购车（公共交通）';
      const canBuyCar = !carCount && s.finance.cash >= 118000;
      items.push({
        icon: '🚗', title: '买车座驾', desc: topCar,
        tag: carCount ? `${carCount}辆座驾` : (canBuyCar ? '可提家用车' : '去看车展'),
        tone: carCount ? 'badge-primary' : (canBuyCar ? 'badge-warning' : 'badge-muted'),
        tab: 'shop', sub: 'car'
      });
    }
    // 5. 配偶/相亲动态
    {
      const p = s.romance.partner;
      let pDesc = '单身 · 可去相亲广场邂逅缘分';
      let pTag = s.romance.candidates.length ? `${s.romance.candidates.length}位待见` : '去脱单';
      let pTone = 'badge-primary';
      if (s.romance.status === 'dating' && p) {
        pDesc = `与 ${p.name} 热恋中（感情 ${p.affection}）`;
        pTag = p.affection >= 72 && s.age >= 20 ? '💍 可求婚领证!' : '约会升温';
        pTone = p.affection >= 72 ? 'badge-warning' : 'badge-primary';
      } else if (s.romance.status === 'married' && p) {
        pDesc = `配偶 ${p.name}（${p.personality} · 年入${fmtMoneyShort(p.quarterlyIncome * 4)}）`;
        pTag = s.children.length < 3 && s.age <= 42 ? '👶 可备孕生娃' : `已婚${Math.floor(s.romance.marriedQuarters / 4)}年`;
        pTone = 'badge-success';
      }
      items.push({ icon: '❤️', title: '配偶与婚恋', desc: pDesc, tag: pTag, tone: pTone, tab: 'family', sub: '' });
    }
    // 6. 工作/学业动态
    if (s.career.hasJob && !s.career.isRetired) {
      const tr = CAREER_TRACKS[s.career.trackId] || CAREER_TRACKS.industry;
      const nearPromo = s.career.level < tr.levels.length - 1 && s.career.performance >= 70;
      items.push({
        icon: '💼', title: '工作事业', desc: `${s.career.title} · 季薪${fmtMoneyShort(s.career.quarterlySalary)}`,
        tag: nearPromo ? '🔥 冲刺晋升!' : '8大赛道可转',
        tone: nearPromo ? 'badge-warning' : 'badge-primary',
        action: 'career'
      });
    } else if (s.career.isRetired) {
      items.push({
        icon: '🌅', title: '退休养老', desc: `每季稳定养老金 ${fmtMoney(s.career.quarterlyPension)}`,
        tag: hasItem(s, 'elder_vip') ? 'VIP康养中' : '去买体检/康养',
        tone: 'badge-success', tab: 'shop', sub: 'life'
      });
    } else {
      items.push({
        icon: '🎓', title: '学业深造', desc: `${s.education.level} · ${s.education.schoolName}`,
        tag: `智力 ${s.stats.intellect}`, tone: 'badge-primary', tab: 'chronicle', sub: 'charts'
      });
    }
    // 7. 创业与投资动态
    {
      const vc = s.finance.ventures.length;
      const ec = s.finance.entities.length;
      const canIPO = s.finance.ventures.some(v => !v.isIPO && v.valuation >= 12000000 && v.stage >= 2);
      const canLaunch = vc === 0 && s.finance.cash >= 18000;
      items.push({
        icon: '🚀', title: '创业与投资',
        desc: vc > 0 ? `掌舵 ${vc} 家公司（权益${fmtMoneyShort(getVentureValue(s))}）` : (ec > 0 ? `${ec}处实体产业运营中` : `股基市值 ${fmtMoneyShort(getFundValue(s) + getStockValue(s))}`),
        tag: canIPO ? '🔔 可冲IPO!' : (vc > 0 ? '去融资/扩产' : (canLaunch ? '可注册创业' : '股基理财')),
        tone: canIPO ? 'badge-warning' : (vc > 0 || ec > 0 ? 'badge-success' : 'badge-primary'),
        tab: 'finance', sub: vc > 0 || canLaunch ? 'startup' : 'market'
      });
    }
    // 8. 子女成长动态
    if (s.children.length > 0) {
      const examKid = s.children.find(c => c.age === 14 || c.age === 17);
      items.push({
        icon: '👶', title: `子女成长 (${s.children.length}娃)`,
        desc: s.children.map(c => `${c.name}(${c.age}岁)`).join('、'),
        tag: examKid ? `⚡ ${examKid.name}备考中` : '调整教育',
        tone: examKid ? 'badge-warning' : 'badge-success',
        tab: 'children', sub: ''
      });
    }
    return items;
  }

  function renderMainTab() {
    const s = state;
    const ev = s.currentEvent || buildQuarterEvent(s);
    const cyc = ECONOMY_CYCLES[s.economy];
    const affairs = buildKeyAffairs(s);
    const majorHighlights = s.logs.filter(l => isMajorLog(l) && l.age === s.age).slice(0, 2);

    return `
      <div class="grid grid-main-split gap-4">
        <div class="space-y-3">
          <!-- 季度进度与快进控制 -->
          <div class="card px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1">
              ${[1, 2, 3, 4].map(q => `
                <span class="badge ${q === s.quarter ? 'badge-primary' : (q < s.quarter ? 'badge-success' : 'badge-muted')}">
                  Q${q}${SEASON_TAG[q]}
                </span>
              `).join('')}
            </div>
            ${!ev.isMilestone ? `
              <div class="flex flex-wrap gap-1">
                ${s.age >= 45 ? `<button onclick="window.LIFE.toggleAnnualPace()" class="btn ${s.flags && s.flags.annualPace ? 'btn-primary' : 'btn-ghost'} btn-sm">${s.flags && s.flags.annualPace ? '⚡ 一年制：开' : '📅 一年制：关'}</button>` : ''}
                <button onclick="window.LIFE.fastForwardYear()" class="btn btn-ghost btn-sm">⏩ 过1年</button>
                <button onclick="window.LIFE.fastForwardToMilestone()" class="btn btn-ghost btn-sm" title="稳健推进至下个考试/节点或最多5年">⚡ 跳至大节点</button>
              </div>
            ` : `<span class="text-xs font-bold text-warning">⚡ 重要人生节点 · 请亲自决定</span>`}
          </div>

          <!-- 当季核心抉择卡 -->
          <div class="card p-4 space-y-3" style="${ev.tone === 'bad' ? 'border-color:var(--error-border);' : (ev.tone === 'good' ? 'border-color:var(--success-border);' : '')}">
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="badge ${ev.tone === 'bad' ? 'badge-error' : (ev.tone === 'good' ? 'badge-success' : (ev.isMilestone ? 'badge-warning' : 'badge-primary'))}">${escapeHtml(ev.badge)}</span>
                <span class="text-xs muted tabular">人生进度 ${s.age} / 100 岁</span>
              </div>
              <h2 class="text-lg font-bold" style="margin:6px 0 4px;">${escapeHtml(ev.title)}</h2>
              <p class="text-sm muted leading-relaxed" style="margin:0;">${escapeHtml(ev.desc)}</p>
            </div>

            <div class="space-y-2">
              ${ev.choices.map((ch, idx) => {
                const cantAfford = ch.cost && s.finance.cash < ch.cost;
                const isDisabled = ch.disabled || cantAfford;
                const tip = ch.disabled ? (ch.disabledTip || '条件不足') : (cantAfford ? `需现金 ${fmtMoney(ch.cost)}` : '');
                const meta = calcChoiceMeta(s, ev, ch);
                const rateCls = meta.fixed ? 'badge-muted' : (meta.successRate >= 75 ? 'badge-success' : (meta.successRate >= 52 ? 'badge-warning' : 'badge-error'));
                return `
                  <button onclick="window.LIFE.choose(${idx})" ${isDisabled ? 'disabled' : ''} class="choice-card">
                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                      <span class="font-bold text-base">${idx + 1}. ${escapeHtml(ch.title)}</span>
                      <span class="badge ${isDisabled ? 'badge-error' : 'badge-muted'}">${isDisabled ? escapeHtml(tip) : escapeHtml(ch.tag || '推荐')}</span>
                    </div>
                    <div class="choice-meta-row">
                      <span class="badge badge-primary" style="font-size:10.5px;">🎯 ${escapeHtml(meta.pathLabel)}</span>
                      <span class="muted" style="font-size:11px;">关联：${escapeHtml(meta.attrText)}</span>
                      <span class="badge ${rateCls} tabular" style="font-size:10.5px;margin-left:auto;">${meta.fixed ? '稳定 100%' : `成功率 ${meta.successRate}%`}</span>
                    </div>
                    <div class="text-xs muted leading-relaxed">${escapeHtml(ch.desc)}</div>
                    <div class="text-xs font-semibold text-primary">预期影响：${escapeHtml(ch.preview)}</div>
                  </button>
                `;
              }).join('')}
            </div>

            ${s.age >= 18 && s.stage === 'work' && !s.career.isRetired ? `
              <div class="divider-t flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="muted">想考公/转大厂/搞科研或转全职创业？</span>
                <button onclick="window.LIFE.openCareerModal()" class="btn btn-ghost btn-sm">🔄 职业赛道转换大厅</button>
              </div>
            ` : ''}
          </div>

          <div class="subtle-box px-3 py-2 text-xs flex items-center gap-2">
            <span>${cyc.icon}</span>
            <span class="muted"><strong style="color:var(--fg);">宏观(${cyc.label})：</strong>${cyc.news} 房价指数 ${s.finance.housePriceIndex.toFixed(2)}x</span>
          </div>
        </div>

        <!-- 重要人生事件与要事直达看板（取代原本的普通流水履历！） -->
        <div class="space-y-3">
          <div class="card p-4 space-y-3">
            <div class="flex items-center justify-between divider-b">
              <h3 class="text-sm font-bold" style="margin:0;">🌟 人生重要事务（点卡片直达办理）</h3>
              <span class="text-xs muted">房/车/配偶/工作/创业</span>
            </div>
            <div class="grid grid-auto-2 gap-2">
              ${affairs.map(a => `
                <button onclick="${a.action === 'career' ? 'window.LIFE.openCareerModal()' : `window.LIFE.jumpTo('${a.tab}','${a.sub || ''}')`}" class="choice-card" style="padding:10px 11px;gap:4px;">
                  <div class="flex items-center justify-between gap-1 w-full">
                    <span class="font-bold text-xs">${a.icon} ${a.title}</span>
                    <span class="badge ${a.tone}" style="font-size:11px;padding:1px 6px;">${escapeHtml(a.tag)}</span>
                  </div>
                  <div class="text-xs muted truncate w-full">${escapeHtml(a.desc)}</div>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="card p-4 space-y-3">
            <div class="flex items-center justify-between divider-b">
              <h3 class="text-sm font-bold" style="margin:0;">📌 今年重要大事记（${s.age}岁）</h3>
              <button onclick="window.LIFE.jumpTo('chronicle','logs')" class="btn btn-ghost btn-sm" style="padding:3px 9px;">往年档案 →</button>
            </div>
            ${majorHighlights.length === 0 ? `
              <div class="subtle-box p-3 text-xs muted">今年（${s.age}岁）暂无重大变故，往年全部大事记与完整履历请点右上角「往年档案」查看。</div>
            ` : `
              <div class="space-y-2">
                ${majorHighlights.map(log => {
                  const badgeCls = ['突发意外', '意外事故', '财务预警', '离婚', '生离死别', '危机考验'].includes(log.tag)
                    ? 'badge-error'
                    : (['意外奇遇', '天降横财', '敲钟上市', '成就', '职场晋升'].includes(log.tag) ? 'badge-warning' : 'badge-primary');
                  return `
                    <div class="subtle-box p-3 space-y-1 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1 min-w-0">
                          <span class="badge ${badgeCls}">${escapeHtml(log.tag)}</span>
                          <strong class="truncate">${escapeHtml(log.title)}</strong>
                        </div>
                        <span class="muted tabular shrink-0">${log.age}岁Q${log.quarter}</span>
                      </div>
                      <div class="muted leading-relaxed">${escapeHtml(log.text)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function renderFinanceTab() {
    const s = state, sub = s.financeSubTab || 'bank', cyc = ECONOMY_CYCLES[s.economy];
    const summary = [
      ['可用现金', fmtMoney(s.finance.cash)],
      ['银行存款', fmtMoney(getDepositValue(s))],
      ['基金+股票', fmtMoney(getFundValue(s) + getStockValue(s))],
      ['实体+创业', fmtMoney(getEntityValue(s) + getVentureValue(s))],
      ['房产+车产', fmtMoney(getHouseValue(s) + getCarValue(s))],
      ['总负债', fmtMoney(getTotalDebt(s))]
    ];

    let body = '';
    if (sub === 'bank') {
      const dr = (cyc.rate * 0.55 * 100).toFixed(2), r1 = ((cyc.rate + 0.004) * 100).toFixed(2), r3 = ((cyc.rate + 0.012) * 100).toFixed(2);
      body = `
        <div class="grid grid-auto-2 gap-4">
          <div class="card p-4 space-y-3">
            <div class="flex items-center justify-between"><h3 class="text-base font-bold" style="margin:0;">🏦 银行存款与存单</h3><span class="badge badge-success">保本稳息</span></div>
            <div class="subtle-box p-3 space-y-2 text-xs">
              <div class="flex justify-between"><span>活期余额（年化 ${dr}%）</span><strong class="tabular text-primary">${fmtMoney(s.finance.demandDeposit)}</strong></div>
              <div class="grid grid-5 gap-1">
                <button onclick="window.LIFE.depositDemand(Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">存25%</button>
                <button onclick="window.LIFE.depositDemand(Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">存50%</button>
                <button onclick="window.LIFE.depositDemand(Math.floor(window.LIFE.getCash()))" class="btn btn-primary btn-sm">全存</button>
                <button onclick="window.LIFE.withdrawDemand(Math.round(window.LIFE.getDemand()*0.5))" class="btn btn-ghost btn-sm">取一半</button>
                <button onclick="window.LIFE.withdrawDemand(window.LIFE.getDemand())" class="btn btn-ghost btn-sm">全取</button>
              </div>
            </div>
            <div class="grid grid-auto-2 gap-2 text-xs">
              <div class="subtle-box p-3 space-y-2">
                <div class="flex justify-between font-bold"><span>1年期定存</span><span class="text-success">${r1}%</span></div>
                <div class="grid grid-4 gap-1">
                  <button onclick="window.LIFE.buyTermDeposit(1,50000)" class="btn btn-ghost btn-sm">5万</button>
                  <button onclick="window.LIFE.buyTermDeposit(1,Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">25%</button>
                  <button onclick="window.LIFE.buyTermDeposit(1,Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">50%</button>
                  <button onclick="window.LIFE.buyTermDeposit(1,Math.floor(window.LIFE.getCash()))" class="btn btn-primary btn-sm">全存</button>
                </div>
              </div>
              <div class="subtle-box p-3 space-y-2">
                <div class="flex justify-between font-bold"><span>3年大额存单</span><span class="text-success">${r3}%</span></div>
                <div class="grid grid-4 gap-1">
                  <button onclick="window.LIFE.buyTermDeposit(3,100000)" class="btn btn-ghost btn-sm">10万</button>
                  <button onclick="window.LIFE.buyTermDeposit(3,Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">25%</button>
                  <button onclick="window.LIFE.buyTermDeposit(3,Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">50%</button>
                  <button onclick="window.LIFE.buyTermDeposit(3,Math.floor(window.LIFE.getCash()))" class="btn btn-primary btn-sm">全存</button>
                </div>
              </div>
            </div>
            ${s.finance.termDeposits.length ? `<div class="space-y-1.5">${s.finance.termDeposits.map(d => `<div class="subtle-box px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular"><div class="min-w-0"><span>${escapeHtml(d.name)} ${(d.annualRate * 100).toFixed(2)}%</span><div class="muted">本金 <strong style="color:var(--fg)">${fmtMoney(d.principal)}</strong> · 剩${d.quartersLeft}季</div></div><button onclick="window.LIFE.withdrawTermDeposit('${d.id}')" class="btn btn-ghost btn-xs shrink-0" title="提前支取仅退回本金，无利息收益">提前取(无息)</button></div>`).join('')}</div>` : ''}
          </div>

          <div class="card p-4 space-y-3">
            <div class="flex items-center justify-between"><h3 class="text-base font-bold" style="margin:0;">💳 借贷与杠杆</h3><span class="badge badge-primary tabular">信用分 ${s.creditScore}</span></div>
            <div class="grid grid-auto-3 gap-2 text-xs">
              <div class="subtle-box p-3 space-y-2">
                <div class="font-bold">消费贷 (8.8%)</div>
                <div class="grid grid-2 gap-1">
                  <button onclick="window.LIFE.takeLoan('consumer',50000)" class="btn btn-ghost btn-sm">5万</button>
                  <button onclick="window.LIFE.takeLoan('consumer',150000)" class="btn btn-ghost btn-sm">15万</button>
                </div>
              </div>
              <div class="subtle-box p-3 space-y-2">
                <div class="font-bold">经营贷 (5.8%)</div>
                <div class="grid grid-2 gap-1">
                  <button onclick="window.LIFE.takeLoan('business',200000)" class="btn btn-ghost btn-sm">20万</button>
                  <button onclick="window.LIFE.takeLoan('business',500000)" class="btn btn-ghost btn-sm">50万</button>
                </div>
              </div>
              <div class="subtle-box p-3 space-y-2">
                <div class="font-bold">亲友借 (1.5%)</div>
                <div class="grid grid-2 gap-1">
                  <button onclick="window.LIFE.takeLoan('family',30000)" class="btn btn-ghost btn-sm">3万</button>
                  <button onclick="window.LIFE.takeLoan('family',100000)" class="btn btn-ghost btn-sm">10万</button>
                </div>
              </div>
            </div>
            <div class="space-y-2 text-xs">
              <div class="muted font-semibold">在还贷款（${s.finance.loans.length}笔）</div>
              ${s.finance.loans.length === 0 ? `<div class="subtle-box p-3 muted">目前零负债，一身轻松！</div>` : s.finance.loans.map(l => `
                <div class="subtle-box p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div class="font-bold">${escapeHtml(l.name)} <span class="muted">(${(l.annualRate * 100).toFixed(1)}%)</span></div>
                    <div class="muted tabular">余 ${fmtMoney(l.remaining)} · 季供 ${fmtMoney(l.quarterlyPayment)} · 剩${l.quartersLeft}季</div>
                  </div>
                  <button onclick="window.LIFE.repayLoanFull('${l.id}')" class="btn btn-ghost btn-sm">全额结清</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (sub === 'market') {
      ensureV22State(s);
      const idxUp = s.finance.marketIndexChange >= 0;
      const sent = s.finance.marketSentiment;
      const sentLabel = sent >= 78 ? '🔥 极度狂热' : (sent >= 60 ? '📈 情绪偏暖' : (sent >= 40 ? '⚖️ 震荡观望' : (sent >= 24 ? '❄️ 悲观承压' : '🧊 极度恐慌')));
      const pulseLeft = Math.max(0, 5 - (s.finance.dailyPulseUsed || 0));
      const intelStockIds = new Set(s.finance.marketIntel.filter(i => i.targetType === 'stock').map(i => i.targetId));
      const intelFundIds = new Set(s.finance.marketIntel.filter(i => i.targetType === 'fund').map(i => i.targetId));
      const proFee = getProVerifyFee(s);

      const sFilter = s.stockFilter || 'all';
      const filteredStocks = s.finance.stocks.filter(st => {
        if (sFilter === 'all') return true;
        if (sFilter === 'held') return st.shares > 0;
        return st.cat === sFilter;
      });
      const fFilter = s.fundFilter || 'all';
      const filteredFunds = s.finance.funds.filter(f => fFilter === 'all' || f.cat === fFilter);

      const totalStockVal = getStockValue(s), totalFundVal = getFundValue(s);
      const floatPnl = roundInt(
        s.finance.stocks.reduce((sum, st) => sum + (st.shares > 0 ? st.shares * (st.price - st.avgCost) : 0), 0) +
        s.finance.funds.reduce((sum, f) => sum + (f.shares > 0 ? f.shares * (f.nav - f.avgCost) : 0), 0)
      );

      body = `
        <div class="space-y-4">
          <!-- 大盘指数与每日看盘控制台 -->
          <div class="market-hero space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div>
                  <div class="text-xs muted">人间综合指数 · 第 <strong class="tabular">${s.finance.marketDay}</strong> 个交易日（${s.birthYear + s.age}年${SEASON_TAG[s.quarter]}）</div>
                  <div class="flex items-center gap-2 mt-1">
                    <span class="text-2xl font-extrabold tabular" style="color:${idxUp ? 'var(--error)' : 'var(--success)'}">${s.finance.marketIndex.toFixed(2)}</span>
                    <span class="${idxUp ? 'pill-up' : 'pill-down'} tabular">${idxUp ? '▲ +' : '▼ '}${(s.finance.marketIndexChange * 100).toFixed(2)}%</span>
                  </div>
                </div>
                ${sparklineSvg(s.finance.marketIndexHistory, idxUp, 110, 38)}
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button onclick="window.LIFE.pulseMarketDay()" ${pulseLeft <= 0 ? 'disabled' : ''} class="btn btn-primary">
                  📅 下一交易日·刷新行情与快讯 <span class="badge" style="background:rgba(255,255,255,0.2);color:#fff;">剩${pulseLeft}/5</span>
                </button>
              </div>
            </div>

            <div class="grid grid-auto-3 gap-2 text-xs divider-t">
              <div class="subtle-box px-3 py-2">
                <div class="flex justify-between"><span class="muted">市场情绪温度</span><strong>${sentLabel} (${sent}°)</strong></div>
                <div class="sentiment-bar"><div class="sentiment-dot" style="left:${clamp(sent, 4, 96)}%;"></div></div>
              </div>
              <div class="subtle-box px-3 py-2 flex items-center justify-between">
                <div><div class="muted">当前持仓浮盈</div><strong class="tabular text-sm" style="color:${floatPnl >= 0 ? 'var(--error)' : 'var(--success)'}">${floatPnl >= 0 ? '+' : ''}${fmtMoney(floatPnl)}</strong></div>
                <div class="text-right"><div class="muted">累计已落袋</div><strong class="tabular text-sm" style="color:${s.finance.realizedInvestProfit >= 0 ? 'var(--error)' : 'var(--success)'}">${s.finance.realizedInvestProfit >= 0 ? '+' : ''}${fmtMoney(s.finance.realizedInvestProfit)}</strong></div>
              </div>
              <div class="subtle-box px-3 py-2 flex items-center justify-between">
                <div><div class="muted">宏观背景</div><strong>${cyc.icon} ${cyc.label}</strong></div>
                <div class="text-right"><div class="muted">股基账户</div><strong>${s.age >= 18 ? '✅ 本人实盘' : (s.age >= 16 ? '🧑 16岁开通' : '🔒 满16岁开通')}</strong></div>
              </div>
            </div>
          </div>

          <!-- 今日财经快讯与真伪核查局 -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold" style="margin:0;">📡 今日财经快讯 · 散户博弈情报局</h3>
                <div class="text-xs muted mt-1">散户信息极度不对称！免费研判把握度仅 <strong>22%~42%</strong>（常遇真假难辨）；付费机构尽调也仅 <strong>38%~56%</strong> 参考倾向，且真消息仍会<strong>见光死</strong>、假消息也会被<strong>游资照炒</strong>！</div>
              </div>
              <span class="badge badge-warning">第 ${s.finance.marketDay} 交易日实时情报</span>
            </div>

            <div class="grid grid-auto-2 gap-3 text-xs">
              ${s.finance.marketIntel.map(item => {
                const isBull = item.dir === 'bull';
                const cardCls = item.status === 'verified_pro'
                  ? (item.guessedTruth === null ? 'intel-bull' : (item.guessedTruth ? 'intel-true' : 'intel-fake'))
                  : (isBull ? 'intel-bull' : 'intel-bear');
                const asset = item.targetType === 'fund'
                  ? s.finance.funds.find(f => f.id === item.targetId)
                  : s.finance.stocks.find(x => x.id === item.targetId);
                const curPx = asset ? (item.targetType === 'fund' ? `净值 ${asset.nav.toFixed(3)}` : `现价 ¥${asset.price.toFixed(2)}`) : '';
                return `
                  <div class="intel-card ${cardCls}">
                    <div class="flex flex-wrap items-center justify-between gap-1">
                      <div class="flex flex-wrap items-center gap-1">
                        <span class="${isBull ? 'pill-up' : 'pill-down'}">${isBull ? '🔥 利好传闻' : '❄️ 利空预警'}</span>
                        <span class="badge badge-primary">${item.targetType === 'fund' ? '基金' : '个股'} · ${escapeHtml(item.targetName)}</span>
                        <span class="badge badge-muted">${escapeHtml(item.source)}</span>
                      </div>
                      <span class="muted tabular">${curPx}</span>
                    </div>
                    <div class="font-bold text-sm leading-relaxed">${escapeHtml(item.headline)}</div>
                    <div class="muted leading-relaxed">${escapeHtml(item.detail)}</div>
                    ${item.verifyNote ? `
                      <div class="subtle-box px-3 py-2 font-semibold" style="background:var(--card);">${escapeHtml(item.verifyNote)}</div>
                    ` : ''}
                    <div class="flex flex-wrap items-center gap-1 mt-1">
                      ${item.status === 'unverified' ? `
                        <button onclick="window.LIFE.verifyIntel('${item.id}','free')" class="btn btn-ghost btn-sm">🧠 散户自判 (免费·22~42%)</button>
                      ` : ''}
                      ${item.status !== 'verified_pro' ? `
                        <button onclick="window.LIFE.verifyIntel('${item.id}','pro')" class="btn btn-primary btn-sm">🔍 付费机构尽调 (${fmtMoneyShort(proFee)} · 约38~56%)</button>
                      ` : `<span class="badge badge-primary">📋 已购研报 (把握~${item.confidence || 46}%)</span>`}
                      <button onclick="window.LIFE.openAssetModal('${item.targetType}','${item.targetId}')" class="btn btn-ghost btn-sm">🎯 去交易/看走势</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            ${s.finance.intelHistory.length ? `
              <div class="divider-t space-y-1 text-xs">
                <div class="font-semibold muted">📋 上期情报真实走势复盘（兑现 / 见光死 / 证伪反转 / 游资乱炒）：</div>
                <div class="grid grid-auto-2 gap-2">
                  ${s.finance.intelHistory.slice(0, 4).map(h => {
                    const up = h.actualPct >= 0;
                    const tagTxt = h.outcomeTag || (h.isTrue ? '✅ 消息属实' : '🚫 假消息反转');
                    return `
                      <div class="subtle-box px-3 py-2 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-1">
                            <span class="badge ${h.isTrue ? 'badge-warning' : 'badge-primary'}" style="padding:0 6px;font-size:11px;">${escapeHtml(tagTxt)}</span>
                            ${h.proMiss ? `<span class="badge badge-error" style="padding:0 6px;font-size:11px;">💥 机构看走眼</span>` : ''}
                            <strong>${escapeHtml(h.targetName)}</strong>
                          </div>
                          <span class="muted truncate" style="display:block;margin-top:2px;">D${h.day} · ${escapeHtml(h.headline)}</span>
                        </div>
                        <span class="${up ? 'pill-up' : 'pill-down'} tabular shrink-0">${up ? '+' : ''}${(h.actualPct * 100).toFixed(1)}%</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- 股票大厅（16只热门股票 + 板块筛选 + K线详情） -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold" style="margin:0;">📈 股票大厅（16只精选标的 · ${s.age >= 16 ? '点击名称看走势图' : '🔒 满16岁开通证券账户'}）</h3>
              </div>
              <span class="text-xs muted tabular">持仓市值 <strong style="color:var(--fg)">${fmtMoney(totalStockVal)}</strong></span>
            </div>

            <div class="filter-pills">
              ${STOCK_CATEGORIES.map(c => `
                <button onclick="window.LIFE.setStockFilter('${c.id}')" class="fpill ${sFilter === c.id ? 'active' : ''}">${c.label}</button>
              `).join('')}
            </div>

            ${filteredStocks.length === 0 ? `
              <div class="subtle-box p-4 text-center text-xs muted">当前筛选下暂无股票（快去选一只潜力股建仓吧）。</div>
            ` : `
              <div class="grid grid-auto-3 gap-3">
                ${filteredStocks.map(st => {
                  const val = roundInt(st.shares * st.price);
                  const pnl = st.shares > 0 ? roundInt(st.shares * (st.price - st.avgCost)) : 0;
                  const pnlPct = st.shares > 0 && st.avgCost > 0 ? ((st.price - st.avgCost) / st.avgCost * 100) : 0;
                  const pos = st.lastChange >= 0;
                  const hasNews = intelStockIds.has(st.id);
                  const locked = s.age < 16;
                  return `
                    <div class="quote-card ${hasNews ? 'has-intel' : ''} ${st.shares > 0 ? 'is-held' : ''} text-xs">
                      <div class="flex justify-between items-start gap-2">
                        <div class="min-w-0">
                          <button onclick="window.LIFE.openAssetModal('stock','${st.id}')" class="detail-link text-sm">
                            <span>${escapeHtml(st.name)}</span>
                            <span class="muted font-medium text-xs">${st.code}</span>
                          </button>
                          <div class="flex flex-wrap items-center gap-1 mt-1">
                            <span class="badge badge-muted" style="font-size:11px;padding:0 6px;">${st.sector}</span>
                            ${st.pe > 0 ? `<span class="muted">PE ${st.pe}</span>` : '<span class="badge badge-error" style="font-size:10px;padding:0 5px;">高风险</span>'}
                            ${st.div >= 0.006 ? `<span class="text-success font-semibold">息${(st.div * 100).toFixed(1)}%</span>` : ''}
                            ${hasNews ? `<span class="badge badge-warning" style="font-size:10px;padding:0 5px;">📡 今日情报</span>` : ''}
                          </div>
                        </div>
                        <div class="text-right shrink-0 tabular">
                          <div class="font-extrabold text-base" style="color:${pos ? 'var(--error)' : 'var(--success)'}">¥${st.price.toFixed(2)}</div>
                          <span class="${pos ? 'pill-up' : 'pill-down'}" style="font-size:11px;padding:1px 6px;">${pos ? '+' : ''}${(st.lastChange * 100).toFixed(1)}%</span>
                        </div>
                      </div>

                      <div class="muted truncate" title="${escapeHtml(st.desc)}">${escapeHtml(st.desc)}</div>

                      <div class="flex items-center justify-between gap-2">
                        <div class="tabular">
                          <div>持仓 <strong>${st.shares}股</strong> <span class="muted">(${fmtMoneyShort(val)})</span></div>
                          ${st.shares > 0 ? `<div style="color:${pnl >= 0 ? 'var(--error)' : 'var(--success)'}">盈亏 ${pnl >= 0 ? '+' : ''}${fmtMoneyShort(pnl)} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</div>` : `<div class="muted">点标题看高清K线</div>`}
                        </div>
                        ${sparklineSvg(st.history, pos, 84, 28)}
                      </div>

                      <div class="trade-grid">
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.1)" ${locked ? 'disabled' : ''} class="trade-btn buy">${locked ? '16岁买' : '买10%'}</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.25)" ${locked ? 'disabled' : ''} class="trade-btn buy">买25%</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.5)" ${locked ? 'disabled' : ''} class="trade-btn buy-strong">半仓</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','sell',0.5)" ${st.shares <= 0 ? 'disabled' : ''} class="trade-btn sell">卖半</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','sell',1)" ${st.shares <= 0 ? 'disabled' : ''} class="trade-btn sell">清仓</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <!-- 基金超市（10只全品类基金 + 分类筛选 · 满16岁开启申购） -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold" style="margin:0;">📊 基金超市（10只全品类 · ${s.age >= 16 ? '点击名称看走势图' : '🔒 满16岁开启申购'}）</h3>
              <span class="text-xs muted tabular">基金总市值 <strong style="color:var(--fg)">${fmtMoney(totalFundVal)}</strong></span>
            </div>

            <div class="filter-pills">
              ${FUND_CATEGORIES.map(c => `
                <button onclick="window.LIFE.setFundFilter('${c.id}')" class="fpill ${fFilter === c.id ? 'active' : ''}">${c.label}</button>
              `).join('')}
            </div>

            <div class="grid grid-auto-2 gap-3">
              ${filteredFunds.map(f => {
                const val = roundInt(f.shares * f.nav);
                const pnl = f.shares > 0 ? roundInt(f.shares * (f.nav - f.avgCost)) : 0;
                const pnlPct = f.shares > 0 && f.avgCost > 0 ? ((f.nav - f.avgCost) / f.avgCost * 100) : 0;
                const pos = f.lastChange >= 0;
                const hasNews = intelFundIds.has(f.id);
                const fundLocked = s.age < 16;
                return `
                  <div class="quote-card ${hasNews ? 'has-intel' : ''} ${f.shares > 0 ? 'is-held' : ''} text-xs">
                    <div class="flex justify-between items-start gap-2">
                      <div class="min-w-0">
                        <button onclick="window.LIFE.openAssetModal('fund','${f.id}')" class="detail-link text-sm">${escapeHtml(f.name)}</button>
                        <div class="flex flex-wrap items-center gap-1 mt-1">
                          <span class="badge badge-muted" style="font-size:11px;padding:0 6px;">${f.risk}</span>
                          ${f.antiCycle ? '<span class="badge badge-success" style="font-size:10px;padding:0 5px;">🛡️ 避险对冲</span>' : ''}
                          ${hasNews ? '<span class="badge badge-warning" style="font-size:10px;padding:0 5px;">📡 今日情报</span>' : ''}
                        </div>
                        <div class="muted mt-1">${escapeHtml(f.desc)}</div>
                      </div>
                      <div class="text-right shrink-0 tabular">
                        <div class="font-extrabold text-sm" style="color:${pos ? 'var(--error)' : 'var(--success)'}">${f.nav.toFixed(3)}</div>
                        <span class="${pos ? 'pill-up' : 'pill-down'}" style="font-size:11px;padding:1px 6px;">${pos ? '+' : ''}${(f.lastChange * 100).toFixed(1)}%</span>
                      </div>
                    </div>

                    <div class="flex items-center justify-between gap-2">
                      <div class="tabular">
                        持有 <strong>${fmtMoney(val)}</strong>
                        ${val > 0 ? `<span style="color:${pnl >= 0 ? 'var(--error)' : 'var(--success)'}">(${pnl >= 0 ? '+' : ''}${fmtMoneyShort(pnl)} / ${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</span>` : ''}
                      </div>
                      ${sparklineSvg(f.history, pos, 96, 30)}
                    </div>

                    <div class="trade-grid">
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.15)" ${fundLocked ? 'disabled' : ''} class="trade-btn buy">${fundLocked ? '16岁买' : '买15%'}</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.35)" ${fundLocked ? 'disabled' : ''} class="trade-btn buy">买35%</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.6)" ${fundLocked ? 'disabled' : ''} class="trade-btn buy-strong">重仓</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','sell',0.5)" ${f.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">卖半</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','sell',1)" ${f.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">清仓</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (sub === 'entity') {
      ensureV22State(s);
      const eFilter = s.entityFilter || 'all';
      const filteredEntities = ENTITY_CATALOG.filter(e => eFilter === 'all' || e.cat === eFilter);
      body = `
        <div class="space-y-4">
          ${s.finance.entities.length ? `
            <div class="card p-4 space-y-3">
              <h3 class="text-base font-bold" style="margin:0;">🏪 名下实体产业（${s.finance.entities.length}处 · 最高可升至 Lv.5）</h3>
              <div class="grid grid-auto-2 gap-3">
                ${s.finance.entities.map(e => `
                  <div class="quote-card text-xs">
                    <div class="flex justify-between items-center">
                      <strong class="text-sm">${escapeHtml(e.name)} <span class="badge badge-primary">Lv.${e.level}</span></strong>
                      <strong class="tabular text-primary">估值 ${fmtMoney(e.marketValue)}</strong>
                    </div>
                    <div class="muted tabular">基准季收 ${fmtMoney(e.quarterlyRevenue)} · 成本 ${fmtMoney(e.quarterlyCost)} · <span class="${e.lastProfit >= 0 ? 'text-success' : 'text-error'} font-bold">上季 ${e.lastProfit >= 0 ? '+' : ''}${fmtMoney(e.lastProfit)}</span></div>
                    <div class="grid grid-3 gap-1">
                      ${[['low_margin', '薄利走量'], ['balanced', '稳健口碑'], ['premium', '高端提价']].map(([sk, sl]) => `
                        <button onclick="window.LIFE.setEntityStrategy('${e.id}','${sk}')" class="btn btn-sm ${(e.strategy || 'balanced') === sk ? 'btn-primary' : 'btn-ghost'}">${sl}</button>
                      `).join('')}
                    </div>
                    <div class="flex gap-2">
                      <button onclick="window.LIFE.upgradeEntity('${e.id}')" ${e.level >= 5 ? 'disabled' : ''} class="btn btn-primary btn-sm flex-1">${e.level >= 5 ? '已满级 Lv.5' : `扩店升级 (${fmtMoneyShort(roundInt(e.investCost * 0.65))})`}</button>
                      <button onclick="window.LIFE.sellEntity('${e.id}')" class="btn btn-ghost btn-sm">转让变现</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold" style="margin:0;">🏗️ 实体业投资市场（18大实业门类 · 满18岁可投资开业）</h3>
              <span class="text-xs muted">支持薄利/稳健/高端经营策略切换</span>
            </div>

            <div class="filter-pills">
              ${ENTITY_CATEGORIES.map(c => `
                <button onclick="window.LIFE.setEntityFilter('${c.id}')" class="fpill ${eFilter === c.id ? 'active' : ''}">${c.label}</button>
              `).join('')}
            </div>

            <div class="grid grid-auto-3 gap-3">
              ${filteredEntities.map(e => {
                const qProfit = e.qRev - e.qCost;
                const payback = Math.max(1, Math.round(e.cost / Math.max(1, qProfit)));
                return `
                  <div class="quote-card text-xs">
                    <div class="space-y-1">
                      <div class="flex justify-between gap-2"><strong class="text-sm">${e.name}</strong><strong class="tabular text-primary shrink-0">${fmtMoney(e.cost)}</strong></div>
                      <div class="muted leading-relaxed">${e.desc}</div>
                      <div class="flex justify-between tabular mt-1">
                        <span class="text-success font-semibold">预估季净利 ~${fmtMoneyShort(qProfit)}</span>
                        <span class="muted">约 ${payback} 季回本</span>
                      </div>
                    </div>
                    <button onclick="window.LIFE.buyEntity('${e.id}')" ${s.finance.cash < e.cost || s.age < 18 ? 'disabled' : ''} class="btn btn-primary w-full">${s.age < 18 ? '需满18岁开业' : (s.finance.cash < e.cost ? '现金不足' : '立即投资开业')}</button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      ensureV22State(s);
      const stages = ['🌱初创', '🌿验证', '🌳扩张', '🦄独角兽', '🔔已IPO'];
      const stFilter = s.startupFilter || 'all';
      const filteredStartups = STARTUP_CATALOG.filter(tpl => stFilter === 'all' || tpl.cat === stFilter);
      body = `
        <div class="space-y-4">
          ${s.finance.ventures.length ? `
            <div class="card p-4 space-y-3">
              <h3 class="text-base font-bold" style="margin:0;">🚀 我创办的企业（${s.finance.ventures.length}/3）</h3>
              <div class="space-y-3">
                ${s.finance.ventures.map(v => {
                  const invCost = roundInt(Math.max(15000, Math.min(5000000, v.valuation * 0.18)));
                  const mktCost = roundInt(Math.max(8000, Math.min(800000, v.valuation * 0.08)));
                  const usedQ = v.actionUsedQ === (s.age * 4 + s.quarter);
                  const invP = getVentureActionProb(s, v, 'invest');
                  const mktP = getVentureActionProb(s, v, 'marketing');
                  const fundP = getVentureActionProb(s, v, 'fundraise');
                  const moProfit = roundInt((v.lastProfit || v.quarterlyProfit || 0) / 3);
                  const yrProfit = roundInt((v.lastProfit || v.quarterlyProfit || 0) * 4);
                  const vPhase = getVenturePhase(v);
                  return `
                    <div class="quote-card text-xs">
                      <div class="flex flex-wrap justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-1"><strong class="text-base">${escapeHtml(v.name)}</strong><span class="badge badge-primary">${v.industry}</span><span class="badge ${vPhase.tone}">${vPhase.short}</span><span class="badge badge-muted">${stages[v.stage]}</span>${usedQ ? '<span class="badge badge-muted">本季已操作</span>' : ''}</div>
                        <div class="tabular">估值 <strong class="text-primary">${fmtMoney(v.valuation)}</strong> · 持股${v.equity}%</div>
                      </div>
                      <div class="muted tabular">运营 ${v.quartersActive} 季 · ${vPhase.desc} · ${v.fundedRound} 轮融资 · <strong class="${moProfit >= 0 ? 'text-success' : 'text-error'}">月均 ${moProfit >= 0 ? '+' : ''}${fmtMoneyShort(moProfit)} / 年化 ${yrProfit >= 0 ? '+' : ''}${fmtMoneyShort(yrProfit)}</strong></div>
                      <div class="flex flex-wrap gap-2">
                        <button onclick="window.LIFE.ventureAction('${v.id}','invest')" ${usedQ ? 'disabled' : ''} class="btn btn-primary btn-sm">扩产(${fmtMoneyShort(invCost)}·${invP}%)</button>
                        <button onclick="window.LIFE.ventureAction('${v.id}','marketing')" ${usedQ ? 'disabled' : ''} class="btn btn-ghost btn-sm">📣 营销(${fmtMoneyShort(mktCost)}·${mktP}%)</button>
                        ${!v.isIPO ? `
                          <button onclick="window.LIFE.ventureAction('${v.id}','fundraise')" ${usedQ ? 'disabled' : ''} class="btn btn-ghost btn-sm">💼 融资(${fundP}%)</button>
                          <button onclick="window.LIFE.ventureAction('${v.id}','ipo')" ${v.valuation < 12000000 || v.stage < 2 ? 'disabled' : ''} class="btn btn-ghost btn-sm">🔔 冲刺IPO</button>
                        ` : ''}
                        <button onclick="window.LIFE.ventureAction('${v.id}','exit')" class="btn btn-ghost btn-sm">出售套现</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold" style="margin:0;">💡 多元创业赛道（草根兼职可做 · 正式创业需离职/硕博）</h3>
                <div class="text-xs muted">每家公司每季最多重点操作 1 次（扩产/营销/融资），均有真实成败概率</div>
              </div>
              ${s.career && s.career.hasJob && !s.career.isRetired && s.career.trackId !== 'freelance' ? `<button onclick="window.LIFE.resignJob()" class="btn btn-danger btn-sm">辞职创业</button>` : '<span class="text-xs muted">最多同时掌舵 3 家公司</span>'}
            </div>

            <div class="filter-pills">
              ${STARTUP_CATEGORIES.map(c => `
                <button onclick="window.LIFE.setStartupFilter('${c.id}')" class="fpill ${stFilter === c.id ? 'active' : ''}">${c.label}</button>
              `).join('')}
            </div>

            <div class="grid grid-auto-3 gap-3">
              ${filteredStartups.map(tpl => {
                const chk = canLaunchStartupCheck(s, tpl);
                return `
                  <div class="quote-card text-xs">
                    <div class="space-y-1">
                      <div class="flex justify-between gap-1"><strong class="text-sm">${tpl.name}</strong><span class="badge badge-muted shrink-0">${tpl.industry}</span></div>
                      <div class="muted leading-relaxed">${tpl.desc}</div>
                      <div class="grid grid-2 gap-1 tabular mt-1">
                        <span>启动 <strong>${fmtMoney(tpl.cost)}</strong></span>
                        <span>天花板 <strong>${fmtMoneyShort(tpl.growthCap)}</strong></span>
                        <span class="${s.stats.intellect >= tpl.minInt ? 'text-success' : 'text-error'}">智力≥${tpl.minInt}</span>
                        <span class="${s.stats.eq >= tpl.minEq ? 'text-success' : 'text-error'}">情商≥${tpl.minEq}</span>
                      </div>
                    </div>
                    <button onclick="window.LIFE.launchStartup('${tpl.id}')" ${chk.ok ? '' : 'disabled'} class="btn btn-primary w-full">${chk.ok ? '注册公司创业' : escapeHtml(chk.reason)}</button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="space-y-3">
        <div class="grid grid-summary gap-2">
          ${summary.map(([k, v]) => `<div class="card px-3 py-2"><div class="text-xs muted">${k}</div><div class="text-sm font-bold tabular">${v}</div></div>`).join('')}
        </div>
        <div class="subtabs">
          ${[['bank', '🏦 存款借贷'], ['market', '📈 基金股票'], ['entity', '🏪 实体产业'], ['startup', '🚀 创业公司']].map(([id, lbl]) => `
            <button onclick="window.LIFE.setFinanceSub('${id}')" class="btn btn-sm ${sub === id ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
          `).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderShopTab() {
    const s = state;
    ensureV22State(s);
    const sub = s.shopSubTab || 'daily';
    let body = '';

    if (sub === 'daily') {
      const b = s.body, sh = getBodyShape(s), bmi = calcBMI(s);
      const dFilter = s.dailyFilter || 'all';
      const ageMatchedAll = DAILY_ACTIVITIES.filter(a => s.age >= a.minAge && (!a.maxAge || s.age <= a.maxAge));
      const acts = ageMatchedAll
        .filter(a => dFilter === 'all' || a.cat === dFilter)
        .slice()
        .sort((a, b) => (a.energy - b.energy) || ((a.price || 0) - (b.price || 0)));
      const lockedFutureCount = DAILY_ACTIVITIES.filter(a => s.age < a.minAge).length;
      const energy = s.daily.energy || 0;
      const maxE = s.daily.maxEnergy || 5;
      const busyE = s.daily.busyAP ?? Math.max(0, 6 - maxE);
      const cookLv = s.daily.cookingLv || 0;

      const buildEffectBadges = (act) => {
        const fx = act.fx || {};
        const arr = [];
        if (fx.weightSmart === 'sculpt' || fx.weightSmart === 'sculpt_pro') arr.push('身材塑形');
        else if (typeof fx.weightSmart === 'number') arr.push(`减重${Math.abs(fx.weightSmart)}kg`);
        else if (fx.weightDelta) arr.push(`体重${fx.weightDelta > 0 ? '+' : ''}${fx.weightDelta}kg`);
        if (fx.looks) arr.push(`颜值${fx.looks > 0 ? '+' : ''}${fx.looks}`);
        if (fx.fit) arr.push(`体能${fx.fit > 0 ? '+' : ''}${fx.fit}`);
        if (act.cat === 'fitness' || act.cat === 'outdoor') arr.push(`锻炼+${act.cat === 'fitness' ? 12 : 10}`);
        if (act.cat === 'cooking') arr.push('饮食+12');
        if (fx.health) arr.push(`健康${fx.health > 0 ? '+' : ''}${fx.health}`);
        if (fx.mood) arr.push(`心态${fx.mood > 0 ? '+' : ''}${fx.mood}`);
        if (fx.intellect) arr.push(`智力+${fx.intellect}`);
        if (fx.eq) arr.push(`情商+${fx.eq}`);
        if (fx.charm) arr.push(`魅力+${fx.charm}`);
        if (fx.parentRel && (s.parents.fatherAlive || s.parents.motherAlive)) arr.push(`父母+${fx.parentRel}`);
        if (fx.partnerAff && s.romance.partner) arr.push(`伴侣+${fx.partnerAff}`);
        if (fx.childBond && s.children.length) arr.push(`亲子+${fx.childBond}`);
        return arr.slice(0, 5);
      };

      const availCats = DAILY_CATEGORIES.filter(c => c.id === 'all' || ageMatchedAll.some(a => a.cat === c.id));

      body = `
        <div class="space-y-4">
          <div class="market-hero space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs muted">${s.age}岁·${getLifeStageLabel(s)}专属生活行为（按精力消耗由小到大排序 · 总6点中状态占${busyE}点，本季可支配 ${maxE} 点）</div>
                <div class="flex flex-wrap items-center gap-1.5 mt-1">
                  <strong class="text-lg">📏 ${b.height.toFixed(1)}cm · ⚖️ ${b.weight.toFixed(1)}kg</strong>
                  <span class="badge ${sh.tone}">${sh.label}${s.age >= 16 ? ` · BMI ${bmi}` : ''}</span>
                  <span class="badge badge-primary">✨ 颜值 ${b.looks}</span>
                  <span class="badge badge-success">💪 体能 ${b.fitScore}</span>
                  <span class="badge ${(b.exercise ?? 50) >= 70 ? 'badge-success' : ((b.exercise ?? 50) < 35 ? 'badge-error' : 'badge-muted')}">🏃 锻炼 ${b.exercise ?? 50}</span>
                  <span class="badge ${(b.diet ?? 60) >= 70 ? 'badge-success' : ((b.diet ?? 60) < 35 ? 'badge-error' : 'badge-muted')}">🥗 饮食 ${b.diet ?? 60}</span>
                </div>
              </div>
              <div class="subtle-box px-3 py-2 text-xs flex items-center gap-2">
                <span class="muted">本季精力</span>
                <div class="energy-pips">
                  ${Array.from({ length: maxE }, (_, i) => `<span class="energy-pip ${i < energy ? 'on' : ''}"></span>`).join('')}
                </div>
                <strong class="tabular text-primary">${energy}/${maxE}</strong>
              </div>
            </div>
            ${s.age >= 10 ? `
              <div class="flex flex-wrap gap-3 text-xs muted tabular">
                <span>🍳 厨艺 Lv.${cookLv}${cookLv > 0 ? `（做饭省${Math.min(35, cookLv * 4)}%）` : ''}</span>
                <span>🏋️ 累计运动 ${s.daily.workoutTotal || 0}次</span>
                ${s.age >= 12 ? `<span>🎣 钓鱼巨物 ${s.daily.fishingBigCatch || 0}次</span>` : ''}
                <span>✨ 累计体验 ${s.daily.totalCount || 0}次</span>
              </div>
            ` : ''}
            ${s.age >= 22 ? (() => {
              const hs = getHairStatus(s);
              return `
                <div class="divider-t space-y-1.5 text-xs">
                  <div class="flex flex-wrap items-center justify-between gap-1.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <strong>💇 头发与防脱管理</strong>
                      <span class="badge ${hs.tone}">发量 ${hs.hair} · ${hs.label}</span>
                      ${hs.prevented ? '<span class="badge badge-success">🛡️ 防脱保护生效中</span>' : ''}
                      ${hs.looksPenalty > 0 ? `<span class="badge badge-error">颜值-${hs.looksPenalty} · 魅力-${hs.charmPenalty}</span>` : ''}
                    </div>
                    <span class="muted">熬夜高压易掉发，可提前预防或补救</span>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <button onclick="window.LIFE.hairCare('prevent')" class="btn btn-ghost btn-xs">🧴 提前预防(¥1.5千·⚡-1)</button>
                    <button onclick="window.LIFE.hairCare('treat')" ${hs.hair >= 85 ? 'disabled' : ''} class="btn btn-ghost btn-xs">💊 药物治疗(¥3.8千·⚡-1)</button>
                    <button onclick="window.LIFE.hairCare('transplant')" ${hs.hair >= 72 ? 'disabled' : ''} class="btn btn-primary btn-xs">🏥 毛囊植发(¥2.8万·⚡-2)</button>
                    <button onclick="window.LIFE.hairCare('wig')" ${hs.hair >= 65 || hs.hasWig ? 'disabled' : ''} class="btn btn-ghost btn-xs">${hs.hasWig ? '🎩 已戴高定假发' : '🎩 定制假发(¥6.5千)'}</button>
                  </div>
                </div>
              `;
            })() : ''}
            ${s.daily.lastNote ? `
              <div class="subtle-box px-3 py-2 text-xs leading-relaxed" style="background:var(--card);white-space:pre-line;">
                <strong>📝 刚刚体验：</strong>${escapeHtml(s.daily.lastNote)}
              </div>
            ` : ''}
          </div>

          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold" style="margin:0;">🎡 当前年龄可进行的生活行为（${acts.length}项 · 低精力优先）</h3>
              <span class="text-xs muted">可用现金 <strong class="tabular" style="color:var(--fg)">${fmtMoney(s.finance.cash)}</strong></span>
            </div>
            ${availCats.length > 2 ? `
              <div class="filter-pills">
                ${availCats.map(c => `
                  <button onclick="window.LIFE.setDailyFilter('${c.id}')" class="fpill ${dFilter === c.id ? 'active' : ''}">${c.label}</button>
                `).join('')}
              </div>
            ` : ''}

            <div class="grid grid-auto-3 gap-3">
              ${acts.map(act => {
                const cookDisc = act.cat === 'cooking' ? Math.max(0.65, 1 - cookLv * 0.04) : 1;
                const price = roundInt(act.price * cookDisc);
                const noEnergy = energy < act.energy;
                const noCash = s.finance.cash < price;
                const disabled = noEnergy || noCash;
                const moneyText = act.cashGain > 0
                  ? `赚取 +${fmtMoneyShort(act.cashGain)}`
                  : (price > 0 ? `花费 ${fmtMoney(price)}` : (s.age < 6 ? '免费（父母陪伴）' : '免费'));
                const btnText = noEnergy
                  ? `精力不足（需⚡${act.energy}）`
                  : (noCash ? `现金不足（需${fmtMoney(price)}）` : (act.cashGain > 0 ? `⚡${act.energy} · 去做（+${fmtMoneyShort(act.cashGain)}）` : `⚡${act.energy} · ${price > 0 ? fmtMoney(price) : '免费'}体验`));
                return `
                  <div class="daily-card text-xs">
                    <div class="space-y-1.5">
                      <div class="flex items-start justify-between gap-2">
                        <strong class="text-sm">${act.icon} ${act.name}</strong>
                        <span class="badge ${act.energy === 1 ? 'badge-success' : (act.energy === 2 ? 'badge-primary' : 'badge-warning')} shrink-0">⚡${act.energy}精力</span>
                      </div>
                      <div class="muted leading-relaxed">${act.desc}</div>
                      <div class="space-y-1 pt-1" style="border-top:1px dashed var(--border);">
                        <div><span class="muted">🧬 属性：</span>${buildEffectBadges(act).join(' · ') || '状态提升'}</div>
                        <div><span class="muted">💰 金钱：</span><strong class="${act.cashGain > 0 ? 'text-success' : (price > 0 ? 'text-warning' : 'text-primary')}">${moneyText}</strong></div>
                        ${act.thought ? `<div><span class="muted">💡 思想：</span><span>${escapeHtml(act.thought)}</span></div>` : ''}
                      </div>
                    </div>
                    <button onclick="window.LIFE.doDailyActivity('${act.id}')" ${disabled ? 'disabled' : ''} class="btn ${disabled ? 'btn-ghost' : 'btn-primary'} btn-sm w-full">${btnText}</button>
                  </div>
                `;
              }).join('')}
            </div>
            ${lockedFutureCount > 0 ? `
              <div class="text-xs muted text-center pt-1">随年龄增长（3岁/6岁/12岁/16岁/18岁）还将陆续解锁另外 ${lockedFutureCount} 项对应阶段生活行为</div>
            ` : ''}
          </div>
        </div>
      `;
    } else if (sub === 'lottery') {
      if (s.age < 18) {
        body = `
          <div class="card p-5 text-center space-y-2">
            <div class="text-2xl">🔒</div>
            <div class="font-bold text-base">满 18 岁解锁合法彩票站</div>
            <div class="text-xs muted">当前 ${s.age} 岁，未成年人禁止购买彩票。好好成长，成年后再来试试手气！</div>
          </div>
        `;
      } else {
      const lot = s.lottery;
      const betsLeft = Math.max(0, 20 - (lot.quarterlyBets || 0));
      const netProfit = (lot.totalWon || 0) - (lot.totalSpent || 0);
      const m = lot.currentMatch;
      const last = lot.lastDraw;
      const pad2 = (n) => String(n).padStart(2, '0');

      body = `
        <div class="space-y-4">
          <div class="lotto-hero space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs muted">🎟️ 第 ${s.birthYear + s.age}-Q${s.quarter} 期 · 幸运彩票站（已下调至贴合现实低概率）</div>
                <div class="flex flex-wrap items-baseline gap-2 mt-1">
                  <span class="text-xs font-bold">🏆 本季头奖超级奖池</span>
                  <span class="text-2xl font-extrabold tabular text-error">${fmtMoney(lot.jackpotPool)}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                <span class="badge badge-warning">本季剩余购彩 ${betsLeft}/20次</span>
                ${lot.jackpotCount > 0 ? `<span class="badge badge-error">👑 已中头奖 ${lot.jackpotCount}次</span>` : ''}
              </div>
            </div>
            <div class="grid grid-3 gap-2 text-xs tabular">
              <div class="subtle-box px-3 py-2" style="background:var(--card);">
                <div class="muted">累计投入 / 税后总中奖</div>
                <strong>${fmtMoneyShort(lot.totalSpent)} / <span class="text-error">${fmtMoneyShort(lot.totalWon)}</span></strong>
              </div>
              <div class="subtle-box px-3 py-2" style="background:var(--card);">
                <div class="muted">购彩净盈亏</div>
                <strong style="color:${netProfit >= 0 ? 'var(--error)' : 'var(--success)'}">${netProfit >= 0 ? '+' : ''}${fmtMoneyShort(netProfit)}</strong>
              </div>
              <div class="subtle-box px-3 py-2" style="background:var(--card);">
                <div class="muted">生涯单次最高中奖</div>
                <strong class="text-primary">${lot.bestWin > 0 ? fmtMoney(lot.bestWin) : '尚未中奖'}</strong>
              </div>
            </div>
          </div>

          ${last ? `
            <div class="card p-4 space-y-2 text-xs" style="border-color:${last.gross >= 10000 ? 'var(--error-border)' : (last.gross > 0 ? 'var(--warning-border)' : 'var(--border)')};">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong class="text-sm">${escapeHtml(last.title)}</strong>
                <span class="badge ${last.gross >= 10000 ? 'badge-error' : (last.gross > 0 ? 'badge-warning' : 'badge-muted')}">${escapeHtml(last.badge)}</span>
              </div>
              ${last.type === 'lotto' && last.winRed ? `
                <div class="space-y-1 py-1">
                  <div class="muted">本期开奖号码（金框为命中号码）：</div>
                  <div class="ball-row">
                    ${last.winRed.map(n => `<span class="lotto-ball red ${last.myRed.includes(n) ? 'hit' : 'dim'}">${pad2(n)}</span>`).join('')}
                    <span class="lotto-ball blue ${last.myBlue === last.winBlue ? 'hit' : 'dim'}">${pad2(last.winBlue)}</span>
                  </div>
                </div>
              ` : ''}
              <div class="leading-relaxed">${escapeHtml(last.detail)}</div>
            </div>
          ` : ''}

          <!-- 1. 超级双色球（冲击千万头奖！） -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold" style="margin:0;">🔴🔵 超级双色球 · 冲击千万改命头奖</h3>
                <div class="text-xs muted mt-1">6红+1蓝即中一等奖（最高受奖池封顶，超1万按法规代扣20%偶然所得税；满18岁可购）</div>
              </div>
              <button onclick="window.LIFE.rerollLuckyNums()" class="btn btn-ghost btn-sm">🎲 机选换号</button>
            </div>
            <div class="subtle-box p-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="text-xs muted mb-2">你的当前心水守号：</div>
                <div class="ball-row">
                  ${(lot.luckyRed || [3, 8, 15, 21, 27, 31]).map(n => `<span class="lotto-ball red">${pad2(n)}</span>`).join('')}
                  <span class="lotto-ball blue">${pad2(lot.luckyBlue || 7)}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <button onclick="window.LIFE.playLottoDraw(1)" ${s.age < 18 || betsLeft <= 0 || s.finance.cash < 2 ? 'disabled' : ''} class="btn btn-ghost btn-sm">单注 ¥2</button>
                <button onclick="window.LIFE.playLottoDraw(5)" ${s.age < 18 || betsLeft <= 0 || s.finance.cash < 10 ? 'disabled' : ''} class="btn btn-ghost btn-sm">5倍 ¥10</button>
                <button onclick="window.LIFE.playLottoDraw(10)" ${s.age < 18 || betsLeft <= 0 || s.finance.cash < 20 ? 'disabled' : ''} class="btn btn-primary btn-sm">10倍 ¥20</button>
                <button onclick="window.LIFE.playLottoDraw(50)" ${s.age < 18 || betsLeft <= 0 || s.finance.cash < 100 ? 'disabled' : ''} class="btn btn-danger btn-sm">50倍豪搏 ¥100</button>
              </div>
            </div>
          </div>

          <!-- 2. 即开刮刮乐 -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold" style="margin:0;">🧧 即开刮刮乐（即买即刮 · 最高百万头奖！）</h3>
              <span class="text-xs muted">${s.age < 18 ? '未满18岁可体验 ¥20 趣味款' : '支持单张手气或五连畅刮'}</span>
            </div>
            <div class="grid grid-auto-3 gap-3">
              ${SCRATCH_CARDS.map(card => {
                const locked = s.age < 18 && card.id !== 'sc20';
                return `
                  <div class="subtle-box p-3 flex flex-col justify-between gap-3 text-xs">
                    <div class="space-y-1">
                      <div class="flex justify-between items-center gap-1">
                        <strong class="text-sm">${card.icon} ${card.name}</strong>
                        <span class="badge badge-error">顶奖${fmtMoneyShort(card.maxPrize)}</span>
                      </div>
                      <div class="muted leading-relaxed">${card.desc}</div>
                      <div class="tabular">单张售价 <strong class="text-primary">${fmtMoney(card.price)}</strong></div>
                    </div>
                    <div class="grid grid-2 gap-2">
                      <button onclick="window.LIFE.buyScratchCard('${card.id}',1)" ${locked || betsLeft < 1 || s.finance.cash < card.price ? 'disabled' : ''} class="btn btn-primary btn-sm">刮 1 张</button>
                      <button onclick="window.LIFE.buyScratchCard('${card.id}',5)" ${locked || betsLeft < 5 || s.finance.cash < card.price * 5 ? 'disabled' : ''} class="btn btn-ghost btn-sm">5连刮(${fmtMoneyShort(card.price * 5)})</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 3. 体育焦点单关竞猜 -->
          ${m ? `
            <div class="card p-4 space-y-3 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-base font-bold" style="margin:0;">⚽ 焦点赛事单关竞猜（步行街天台杯）</h3>
                  <div class="muted mt-1">${m.league}：<strong>${m.home}</strong> VS <strong>${m.away}</strong>（每季一场，满18岁开放）</div>
                </div>
                <span class="badge ${m.betDone ? 'badge-muted' : 'badge-warning'}">${m.betDone ? '本季已结算' : '火热开盘中'}</span>
              </div>
              <div class="grid grid-3 gap-2">
                ${[
                  [0, `${m.home} 胜`, m.odds[0]],
                  [1, '平局 / 加时', m.odds[1]],
                  [2, `${m.away} 胜`, m.odds[2]]
                ].map(([idx, lbl, odd]) => `
                  <div class="subtle-box p-3 space-y-2 text-center">
                    <div class="font-bold">${lbl}</div>
                    <div class="text-base font-extrabold tabular text-primary">${odd.toFixed(2)}x</div>
                    <div class="grid grid-2 gap-1">
                      <button onclick="window.LIFE.betSportsMatch(${idx},500)" ${s.age < 18 || m.betDone || s.finance.cash < 500 ? 'disabled' : ''} class="btn btn-ghost btn-sm">¥500</button>
                      <button onclick="window.LIFE.betSportsMatch(${idx},3000)" ${s.age < 18 || m.betDone || s.finance.cash < 3000 ? 'disabled' : ''} class="btn btn-primary btn-sm">¥3千</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${lot.history && lot.history.length ? `
            <div class="card p-4 space-y-2 text-xs">
              <div class="font-bold">📜 近期购彩战绩</div>
              <div class="grid grid-auto-2 gap-2">
                ${lot.history.slice(0, 6).map(h => `
                  <div class="subtle-box px-3 py-2 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-semibold truncate">${escapeHtml(h.game)}</div>
                      <div class="muted truncate">${h.age}岁Q${h.quarter} · 投入${fmtMoneyShort(h.spent)}</div>
                    </div>
                    <strong class="tabular shrink-0 ${h.net > h.spent ? 'text-error' : 'muted'}">${h.net > 0 ? `+${fmtMoneyShort(h.net)}` : '未中'}</strong>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
      }
    } else if (sub === 'house') {
      body = `
        <div class="space-y-4">
          ${s.assets.houses.length ? `
            <div class="card p-4 space-y-3">
              <h3 class="text-base font-bold" style="margin:0;">🔑 名下房产（${s.assets.houses.length}套 · 学区加成 +${getSchoolHouseBonus(s)}）</h3>
              <div class="grid grid-auto-2 gap-3">
                ${s.assets.houses.map(h => {
                  const pnl = h.currentValue - h.purchasePrice, rent = roundInt(h.currentValue * h.rentRate);
                  return `
                    <div class="subtle-box p-3 space-y-2 text-xs">
                      <div class="flex justify-between"><strong class="text-sm">${h.name}</strong><span class="badge ${h.isRented ? 'badge-success' : 'badge-primary'}">${h.isRented ? `出租 +${fmtMoneyShort(rent)}/季` : '自住'}</span></div>
                      <div class="muted tabular">买价 ${fmtMoney(h.purchasePrice)} · 现估 <strong style="color:var(--fg)">${fmtMoney(h.currentValue)}</strong> <span style="color:${pnl >= 0 ? 'var(--error)' : 'var(--success)'}">(${pnl >= 0 ? '+' : ''}${fmtMoneyShort(pnl)})</span></div>
                      <div class="flex gap-2">
                        <button onclick="window.LIFE.toggleHouseRent('${h.id}')" class="btn btn-ghost btn-sm">改${h.isRented ? '自住' : '出租'}</button>
                        <button onclick="window.LIFE.sellHouse('${h.id}')" class="btn btn-ghost btn-sm">出售</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap justify-between gap-2"><h3 class="text-base font-bold" style="margin:0;">🏙️ ${s.city.name}楼盘（房价指数 ${s.finance.housePriceIndex.toFixed(2)}x）</h3><span class="text-xs muted">支持全款或3成首付按揭</span></div>
            <div class="grid grid-auto-3 gap-3">
              ${HOUSE_CATALOG.map(h => {
                const price = getHousePrice(s, h), down = roundInt(price * 0.3);
                return `
                  <div class="subtle-box p-3 flex flex-col justify-between gap-3 text-xs">
                    <div class="space-y-1">
                      <div class="flex justify-between"><strong class="text-sm">${h.name}</strong>${h.schoolBonus >= 15 ? '<span class="badge badge-warning">学区王</span>' : ''}</div>
                      <div class="muted leading-relaxed">${h.desc}</div>
                      <div class="tabular mt-1">总价 <strong class="text-primary text-sm">${fmtMoney(price)}</strong> · 首付 ${fmtMoney(down)}</div>
                      <div class="text-success">学区+${h.schoolBonus} · 幸福+${h.moodBonus} · 魅力+${h.charmBonus}</div>
                    </div>
                    <div class="grid grid-2 gap-2">
                      <button onclick="window.LIFE.buyHouse('${h.id}',true)" ${s.age < 18 || s.finance.cash < down ? 'disabled' : ''} class="btn btn-primary btn-sm">3成按揭</button>
                      <button onclick="window.LIFE.buyHouse('${h.id}',false)" ${s.age < 18 || s.finance.cash < price ? 'disabled' : ''} class="btn btn-ghost btn-sm">全款买</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (sub === 'car') {
      body = `
        <div class="space-y-4">
          ${s.assets.cars.length ? `
            <div class="card p-4 space-y-2">
              <h3 class="text-base font-bold" style="margin:0;">🚘 私人车库</h3>
              <div class="grid grid-auto-2 gap-2">
                ${s.assets.cars.map(c => `<div class="subtle-box p-3 flex justify-between items-center text-xs"><div><strong>${c.name}</strong><div class="muted tabular">现值 ${fmtMoney(c.currentValue)} · 季养 ${fmtMoney(c.quarterlyUpkeep)}</div></div><button onclick="window.LIFE.sellCar('${c.id}')" class="btn btn-ghost btn-sm">卖车</button></div>`).join('')}
              </div>
            </div>
          ` : ''}
          <div class="card p-4 space-y-3">
            <h3 class="text-base font-bold" style="margin:0;">🏎️ 汽车展厅</h3>
            <div class="grid grid-auto-3 gap-3">
              ${CAR_CATALOG.map(c => `
                <div class="subtle-box p-3 flex flex-col justify-between gap-3 text-xs">
                  <div class="space-y-1">
                    <div class="flex justify-between"><strong class="text-sm">${c.name}</strong><strong class="tabular text-primary">${fmtMoney(c.price)}</strong></div>
                    <div class="muted leading-relaxed">${c.desc}</div>
                    <div class="muted tabular">季养车 ${fmtMoney(c.upkeep)} · 魅力+${c.charm} · 情商+${c.eq}</div>
                  </div>
                  <button onclick="window.LIFE.buyCar('${c.id}')" ${s.age < 18 || s.finance.cash < c.price ? 'disabled' : ''} class="btn btn-primary w-full">${s.age < 18 ? '需满18岁' : (s.finance.cash < c.price ? '现金不足' : '全款提车')}</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="card p-4 space-y-3">
          <h3 class="text-base font-bold" style="margin:0;">✨ 品质生活、体检与高端养老</h3>
          <div class="grid grid-auto-3 gap-3">
            ${LIFESTYLE_ITEMS.map(item => {
              const owned = !item.repeatable && hasItem(s, item.id);
              return `
                <div class="subtle-box p-3 flex flex-col justify-between gap-3 text-xs">
                  <div class="space-y-1">
                    <div class="flex justify-between gap-2"><strong class="text-sm">${item.name}</strong><strong class="tabular text-primary">${fmtMoney(item.price)}</strong></div>
                    <div class="muted leading-relaxed">${item.desc}</div>
                  </div>
                  <button onclick="window.LIFE.buyLifestyleItem('${item.id}')" ${owned || s.finance.cash < item.price ? 'disabled' : ''} class="btn ${owned ? 'btn-ghost' : 'btn-primary'} w-full">${owned ? '✓ 已拥有' : (s.finance.cash < item.price ? '现金不足' : '立即购买')}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    const shopTabs = [
      ['daily', `🎡 日常生活(⚡${s.daily.energy})`],
      ...(s.age >= 18 ? [['lottery', '🎟️ 幸运彩票']] : []),
      ['house', '🏠 房产置业'],
      ['car', '🚗 爱车展厅'],
      ['life', '✨ 品质养生']
    ];
    return `
      <div class="space-y-3">
        <div class="subtabs">
          ${shopTabs.map(([id, lbl]) => `
            <button onclick="window.LIFE.setShopSub('${id}')" class="btn btn-sm ${sub === id ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
          `).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderFamilyTab() {
    const s = state, p = s.romance.partner, anyParent = s.parents.fatherAlive || s.parents.motherAlive;
    ensureV40State(s);
    const relOrder = ['parents', 'partner', 'inlaws', 'children', 'bestie', 'friends', 'biz_partner'];
    const relList = relOrder.map(k => s.relations && s.relations[k]).filter(r => r && r.unlocked);
    const treatCostFor = (k) => s.age < 18 ? 300 : (k === 'biz_partner' || k === 'inlaws' ? 3500 : 1200);
    return `
      <div class="space-y-4">
        <div class="card p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 divider-b">
            <div>
              <h3 class="text-base font-bold" style="margin:0;">👥 人际关系表</h3>
              <div class="text-xs muted">事件抉择、生意盈亏与日常往来都会影响关系；危机时可消耗关系「请人帮忙」</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="badge ${s.daily && s.daily.energy > 0 ? 'badge-primary' : 'badge-warning'}">⚡ 本季余 ${s.daily ? s.daily.energy : 0}/${s.daily ? s.daily.maxEnergy : 6} 点精力</span>
              <span class="badge badge-muted">已结识 ${relList.length} 组关系</span>
            </div>
          </div>
          <div class="rel-grid text-xs">
            ${relList.map(r => {
              const tier = getRelationTier(r.score);
              const used = Boolean(s.flags && s.flags.relInteractUsed && s.flags.relInteractUsed[r.id]);
              const tc = treatCostFor(r.id);
              const barCol = r.score >= 76 ? 'var(--success)' : (r.score >= 45 ? 'var(--primary)' : 'var(--error)');
              return `
                <div class="subtle-box rel-card">
                  <div class="flex items-center justify-between gap-1">
                    <div class="font-bold truncate">${r.icon} ${escapeHtml(r.role)} · ${escapeHtml(r.name)}</div>
                    <span class="badge ${tier.cls} shrink-0">${tier.label}</span>
                  </div>
                  <div class="flex items-center justify-between gap-2 tabular">
                    <div class="bar-track flex-1" style="margin-top:0;"><div class="bar-fill" style="width:${clamp(r.score, 0, 100)}%;background:${barCol};"></div></div>
                    <strong>${r.score}/100</strong>
                  </div>
                  <div class="muted truncate" style="font-size:11px;">近况：${escapeHtml(r.lastNote || '保持联系')}</div>
                  <div class="flex gap-1.5 pt-0.5">
                    <button onclick="window.LIFE.interactRelation('${r.id}','chat')" ${used ? 'disabled' : ''} class="btn btn-ghost btn-xs flex-1">${used ? '本季已互动' : '💬 陪伴(⚡-1)'}</button>
                    <button onclick="window.LIFE.interactRelation('${r.id}','treat')" ${used || s.finance.cash < tc ? 'disabled' : ''} class="btn btn-primary btn-xs flex-1">🎁 走动(⚡-1·${fmtMoneyShort(tc)})</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="card p-4 space-y-3 text-xs">
          ${(() => {
            const maxPAge = Math.max(s.parents.fatherAlive ? s.parents.fatherAge : 0, s.parents.motherAlive ? s.parents.motherAge : 0);
            const compRate = getParentComplianceRate(s);
            const advUsed = s.flags && s.flags.parentAdviseQ === (s.age * 4 + s.quarter);
            return `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="flex flex-wrap items-center gap-1.5">
                <strong class="text-sm">🏡 原生家庭 · ${s.origin.label}</strong>
                <span class="badge badge-muted">亲密 ${s.parents.relation}</span>
                <span class="badge ${s.parents.health >= 65 ? 'badge-success' : (s.parents.health >= 40 ? 'badge-warning' : 'badge-error')}">健康 ${s.parents.health || 75}</span>
                ${s.parents.livingWith ? '<span class="badge badge-success">已同住</span>' : ''}
                ${anyParent && maxPAge >= 60 ? `<span class="badge ${compRate >= 65 ? 'badge-success' : (compRate >= 45 ? 'badge-warning' : 'badge-error')}">老年听劝率 ${compRate}%</span>` : ''}
              </div>
              <div class="muted mt-1">
                父：${s.parents.fatherAlive ? `${s.parents.fatherAge}岁 ${s.origin.fatherJob}${s.parents.fatherTrait ? `（${s.parents.fatherTrait.name}）` : ''}` : '已故'} ｜
                母：${s.parents.motherAlive ? `${s.parents.motherAge}岁 ${s.origin.motherJob}${s.parents.motherTrait ? `（${s.parents.motherTrait.name}）` : ''}` : '已故'}
              </div>
              ${s.parents.parentingStyle ? `
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  <span class="badge badge-primary">教养：${escapeHtml(s.parents.parentingStyle.name)}</span>
                  <span class="muted">${escapeHtml(s.parents.parentingStyle.desc)}</span>
                </div>
              ` : ''}
            </div>
            ${anyParent ? `
              <div class="flex flex-wrap gap-1.5">
                <button onclick="window.LIFE.visitParents(false)" class="btn btn-ghost btn-sm">回家陪伴(⚡-1)</button>
                <button onclick="window.LIFE.visitParents(true)" ${s.finance.cash < 10000 ? 'disabled' : ''} class="btn btn-primary btn-sm">孝敬¥1万</button>
                ${s.age >= 20 ? `<button onclick="window.LIFE.toggleParentsLiveIn()" class="btn btn-ghost btn-sm">${s.parents.livingWith ? '安排分住' : '接来同住'}</button>` : ''}
              </div>
            ` : ''}
          </div>
          ${anyParent && maxPAge >= 60 ? `
            <div class="divider-t space-y-1.5">
              <div class="muted">👵 老年沟通（按父母性格+亲密+情商判定，当前听劝率 <strong>${compRate}%</strong>；强势/严厉/节俭性格常不听劝）</div>
              <div class="flex flex-wrap gap-1.5">
                <button onclick="window.LIFE.adviseParents('checkup')" ${advUsed ? 'disabled' : ''} class="btn btn-ghost btn-xs">🏥 劝全面体检(¥3千·⚡-1)</button>
                <button onclick="window.LIFE.adviseParents('scam')" ${advUsed ? 'disabled' : ''} class="btn btn-ghost btn-xs">🛡️ 劝防保健品骗局(⚡-1)</button>
                <button onclick="window.LIFE.adviseParents('lifestyle')" ${advUsed ? 'disabled' : ''} class="btn btn-ghost btn-xs">🥗 劝清淡饮食散步(⚡-1)</button>
              </div>
            </div>
          ` : ''}
            `;
          })()}
          ${s.age >= 20 ? `
            <div class="divider-t flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>🧹 家庭保姆（${(s.nannies || []).length}/2）</strong>
                <span class="muted"> — 每季工资约 ${fmtMoneyShort(roundInt(12000 * s.city.livingMult))}，照料老人孩子并提升精力（偶有突发小事）</span>
              </div>
              <button onclick="window.LIFE.hireNanny()" ${(s.nannies || []).length >= 2 ? 'disabled' : ''} class="btn btn-primary btn-xs">+ 聘请保姆</button>
            </div>
            ${(s.nannies || []).length > 0 ? `
              <div class="flex flex-wrap gap-2">
                ${s.nannies.map(n => `
                  <div class="subtle-box px-2.5 py-1.5 flex items-center gap-2">
                    <span>${escapeHtml(n.name)}（口碑 ${n.quality} · ${fmtMoneyShort(n.qSalary)}/季）</span>
                    <button onclick="window.LIFE.fireNanny('${n.id}')" class="btn btn-danger btn-xs">辞退</button>
                  </div>
                `).join('')}
              </div>
            ` : ''}
            <div class="divider-t flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>👨‍🍳 私人厨师上门做饭（${s.privateChef ? '1/1' : '0/1'}）</strong>
                <span class="muted"> — 每季约 ${fmtMoneyShort(roundInt(18000 * s.city.livingMult))}，三餐科学配餐，饮食+8/季(最高94)、健康+1、精力+3</span>
              </div>
              ${s.privateChef
                ? `<button onclick="window.LIFE.fireChef()" class="btn btn-danger btn-xs">解约私厨 ${escapeHtml(s.privateChef.name)}（${escapeHtml(s.privateChef.style)}）</button>`
                : `<button onclick="window.LIFE.hireChef()" class="btn btn-primary btn-xs">+ 聘请私厨上门</button>`}
            </div>
          ` : ''}
        </div>

        ${anyParent ? (() => {
          const fa = getFamilyAssetDisplay(s);
          const fInc = s.origin.fatherAnnualIncome || roundInt((s.origin.annualIncome || 0) * 0.5);
          const mInc = s.origin.motherAnnualIncome || Math.max(0, (s.origin.annualIncome || 0) - fInc);
          const probeP = getProbeAssetsRate(s);
          const askP = getAskAssetsRate(s);
          const manageP = getManageAssetsRate(s);
          return `
            <div class="card p-4 space-y-2.5 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <strong class="text-sm">🏦 原生家庭资产与家底</strong>
                  <span class="badge ${fa.tone}">${fa.badge}</span>
                </div>
                <strong class="text-sm tabular text-primary">${fa.text}</strong>
              </div>
              <div class="grid grid-2 gap-2">
                <div class="subtle-box px-2.5 py-1.5 tabular">
                  <span class="muted">父亲年入估算：</span><strong>${s.parents.fatherAlive ? fmtMoneyShort(fInc) : '—'}</strong>
                </div>
                <div class="subtle-box px-2.5 py-1.5 tabular">
                  <span class="muted">母亲年入估算：</span><strong>${s.parents.motherAlive ? fmtMoneyShort(mInc) : '—'}</strong>
                </div>
              </div>
              <div class="muted leading-relaxed">${fa.desc}</div>
              <div class="flex flex-wrap gap-1.5">
                ${fa.level < 1 ? `<button onclick="window.LIFE.probeFamilyAssets()" ${s.age < 12 ? 'disabled' : ''} class="btn btn-ghost btn-xs">${s.age < 12 ? '🔍 满12岁可洞察家底' : `🔍 凭学识/智力/情商洞察大概(${probeP}%·⚡-1)`}</button>` : ''}
                ${fa.level < 2 ? `<button onclick="window.LIFE.askParentsAssets()" ${s.age < 18 ? 'disabled' : ''} class="btn btn-ghost btn-xs">${s.age < 18 ? '💬 满18岁可向父母打听' : `💬 向父母打听家底(${askP}%·⚡-1)`}</button>` : ''}
                ${!s.parents.assetsHandedOver ? `<button onclick="window.LIFE.requestManageFamilyAssets()" ${s.age < 24 ? 'disabled' : ''} class="btn btn-primary btn-xs">${s.age < 24 ? '🤝 满24岁可请求接手' : `🤝 请求接手打理(${manageP}%·⚡-1)`}</button>` : `<button onclick="window.LIFE.withdrawFamilyAssets()" class="btn btn-primary btn-xs">💸 支取25%用于个人周转</button>`}
              </div>
            </div>
          `;
        })() : ''}

        ${s.age < 18 ? `
          <div class="card p-5 text-center space-y-2"><div class="text-2xl">🌸</div><div class="font-bold">满 18 岁解锁恋爱与相亲广场</div><div class="text-xs muted">先好好读书长身体，好缘分在大学和成人世界等你！</div></div>
        ` : (p ? `
          <div class="card p-4 space-y-4">
            <div class="flex flex-wrap justify-between gap-2">
              <div>
                <div class="flex items-center gap-2"><strong class="text-lg">${escapeHtml(p.name)}</strong><span class="badge ${s.romance.status === 'married' ? 'badge-success' : 'badge-primary'}">${s.romance.status === 'married' ? `已婚 · 携手${Math.floor(s.romance.marriedQuarters / 4)}年` : `恋爱中 ${s.romance.datingQuarters}季（可不婚/可分手）`}</span></div>
                <div class="text-xs muted mt-1">${p.gender} · ${p.age}岁${p.height ? ` · ${p.height}cm` : ''} · ${p.job} · ${p.source}</div>
              </div>
              <div class="text-right"><div class="text-xs muted">感情值</div><div class="text-lg font-extrabold tabular text-primary">${p.affection}/100</div></div>
            </div>
            <div class="grid grid-auto-2 gap-2 text-xs">
              <div class="subtle-box p-3"><div class="muted">家庭条件</div><div class="font-bold text-sm mt-1">${p.familyLabel}</div><div class="muted mt-1">${p.familyDesc}</div></div>
              <div class="subtle-box p-3"><div class="muted">对象年收入</div><div class="font-bold text-sm tabular text-success mt-1">月 ${fmtMoneyShort(roundInt(p.quarterlyIncome / 3))} / 年 ${fmtMoneyShort(p.quarterlyIncome * 4)}</div><div class="muted mt-1">${s.romance.status === 'married' ? '已并入家庭账本' : '婚后按季并入家庭账本'}</div></div>
              <div class="subtle-box p-3"><div class="muted">对你的支持度</div><div class="font-bold text-sm tabular text-primary mt-1">${p.support} / 100</div><div class="muted mt-1">${p.support >= 75 ? '神仙队友，事业创业强力加持！' : (p.support >= 55 ? '相互扶持稳健同行' : '需多沟通磨合')}</div></div>
              <div class="subtle-box p-3"><div class="muted">性格 · 颜值 ${p.beauty}</div><div class="font-bold text-sm mt-1">${p.personality}</div><div class="muted mt-1">${p.personalityDesc}</div></div>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button onclick="window.LIFE.partnerInteract('date')" class="btn btn-ghost btn-sm">🍽️ 约会(¥2千·⚡-1)</button>
              <button onclick="window.LIFE.partnerInteract('deep_talk')" class="btn btn-ghost btn-sm">💬 交心沟通(⚡-1)</button>
              <button onclick="window.LIFE.partnerInteract('travel')" class="btn btn-ghost btn-sm">✈️ 甜蜜出游(¥8千·⚡-2)</button>
              <button onclick="window.LIFE.partnerInteract('help_career')" class="btn btn-ghost btn-sm">📈 支持事业(¥5千·⚡-1)</button>
              <button onclick="window.LIFE.partnerInteract('gift')" class="btn btn-ghost btn-sm">🎁 送礼(¥1.2万)</button>
              ${s.romance.status === 'dating'
                ? `<button onclick="window.LIFE.partnerInteract('propose')" class="btn btn-primary btn-sm">💍 求婚领证办婚礼</button>`
                : `<button onclick="window.LIFE.partnerInteract('baby')" class="btn btn-primary btn-sm">👶 备孕生宝宝(¥1.8万)</button>`}
              <button onclick="window.LIFE.partnerInteract('breakup')" class="btn btn-danger btn-sm">${s.romance.status === 'married' ? '协议离婚' : '和平分手'}</button>
            </div>
          </div>
        ` : `
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div><h3 class="text-base font-bold" style="margin:0;">💘 缘分邂逅与相亲广场</h3><div class="text-xs muted">自身身高(${s.body.height.toFixed(0)}cm)、身材(${getBodyShape(s).label})与颜值(${s.body.looks})均影响牵手率！</div></div>
              <div class="flex flex-wrap gap-1">
                <button onclick="window.LIFE.refreshMatch('mixed')" class="btn btn-ghost btn-sm">免费刷新</button>
                <button onclick="window.LIFE.refreshMatch('matchmaker')" class="btn btn-ghost btn-sm">红娘(¥3千)</button>
                <button onclick="window.LIFE.refreshMatch('elite')" class="btn btn-primary btn-sm">高端局(¥2万)</button>
              </div>
            </div>
            ${s.romance.candidates.length === 0 ? `<div class="subtle-box p-4 text-center text-xs muted">点击上方按钮刷新相亲/邂逅人选</div>` : `
              <div class="grid grid-auto-2 gap-3">
                ${s.romance.candidates.map(c => `
                  <div class="subtle-box p-3 space-y-2 text-xs">
                    <div class="flex justify-between gap-2">
                      <div><strong class="text-sm">${escapeHtml(c.name)} · ${c.age}岁${c.height ? ` · ${c.height}cm` : ''} · ${c.job}</strong><div class="muted">${c.source} · 颜值 ${c.beauty}</div></div>
                      <span class="badge ${c.familyKey === 'elite' || c.familyKey === 'rich' ? 'badge-warning' : 'badge-primary'}">${c.familyLabel}</span>
                    </div>
                    <div class="grid grid-3 gap-1 text-center">
                      <div class="card" style="padding:6px 4px;border-radius:8px;"><div class="muted">年收入</div><strong class="tabular text-success">${fmtMoneyShort(c.quarterlyIncome * 4)}</strong></div>
                      <div class="card" style="padding:6px 4px;border-radius:8px;"><div class="muted">支持度</div><strong class="tabular text-primary">${c.support}</strong></div>
                      <div class="card" style="padding:6px 4px;border-radius:8px;"><div class="muted">性格</div><strong>${c.personality}</strong></div>
                    </div>
                    <div class="muted leading-relaxed">${c.familyDesc} ${c.personalityDesc}</div>
                    <button onclick="window.LIFE.pursue('${c.id}')" class="btn btn-primary w-full">主动追求 / 约会见面</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        `)}
      </div>
    `;
  }

  function renderChildrenTab() {
    const s = state, sb = getSchoolHouseBonus(s);
    return `
      <div class="space-y-4">
        <div class="card p-4 flex flex-wrap justify-between items-center gap-2 text-xs">
          <div><strong class="text-sm">👶 子女养育与成长引导</strong> <span class="muted">学区加成 <strong class="text-primary">+${sb}</strong> · 家长引导消耗本季精力</span></div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="badge ${s.daily && s.daily.energy > 0 ? 'badge-primary' : 'badge-warning'}">⚡ 本季余 ${s.daily ? s.daily.energy : 0}/${s.daily ? s.daily.maxEnergy : 6} 点精力</span>
            ${s.romance.status === 'married' && s.children.length < 3 ? `<button onclick="window.LIFE.partnerInteract('baby')" class="btn btn-primary btn-sm">+ 备孕生娃(¥1.8万)</button>` : ''}
          </div>
        </div>
        ${s.children.length === 0 ? `<div class="card p-5 text-center space-y-2"><div class="text-2xl">🍼</div><div class="font-bold">目前还没有孩子</div><div class="text-xs muted">结婚后可备孕迎来宝宝，全程见证上学、高考、成家与养老反哺！</div></div>` : `
          <div class="grid grid-auto-2 gap-3">
            ${s.children.map(c => {
              const dir = c.direction || '稳步成长';
              const dirWarn = ['沉迷屏幕', '略显贪玩', '青春叛逆'].includes(dir);
              return `
              <div class="card p-4 space-y-3 text-xs">
                <div class="flex justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1">
                      <strong class="text-base">${escapeHtml(c.name)}</strong>
                      <span class="badge badge-muted">${c.gender}·${c.age}岁</span>
                      <span class="badge badge-primary">${c.talent}</span>
                      <span class="badge ${dirWarn ? 'badge-warning' : 'badge-success'}">方向：${escapeHtml(dir)}</span>
                    </div>
                    <div class="muted mt-1">${c.age < 22 ? `学业：${c.eduLevel}` : `${c.eduLevel} · ${c.careerTitle || '就业中'}`}${c.married ? ' · 💍已婚' : ''}${c.hasGrandchild ? ' · 👶有孙辈' : ''}</div>
                  </div>
                  ${c.annualIncome > 0 ? `<div class="text-right tabular"><div class="muted">年入</div><strong class="text-success">${fmtMoney(c.annualIncome)}</strong></div>` : ''}
                </div>
                <div class="grid grid-4 gap-1 text-center">
                  <div class="subtle-box py-2"><div class="muted">健康</div><strong class="tabular">${c.health}</strong></div>
                  <div class="subtle-box py-2"><div class="muted">智力</div><strong class="tabular text-primary">${c.intellect}</strong></div>
                  <div class="subtle-box py-2"><div class="muted">快乐</div><strong class="tabular">${c.happiness}</strong></div>
                  <div class="subtle-box py-2"><div class="muted">亲密</div><strong class="tabular text-success">${c.bond}</strong></div>
                </div>
                ${c.age < 22 ? `
                  <div class="space-y-1">
                    <div class="muted">培养方式（季费约 ${fmtMoney(c.quarterlyCost)}）</div>
                    <div class="grid grid-3 gap-1">
                      ${[['normal', '快乐放养'], ['cram', '课外培优'], ['elite', '精英私教']].map(([k, lbl]) => `
                        <button onclick="window.LIFE.setChildStyle('${c.id}','${k}')" class="btn btn-sm ${c.eduStyle === k ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}
                <div class="space-y-1">
                  <div class="muted">🧭 家长正向引导（消耗本季精力，助孩子纠偏成才）</div>
                  <div class="flex flex-wrap gap-1.5">
                    <button onclick="window.LIFE.accompanyChild('${c.id}','study')" class="btn btn-ghost btn-xs">📚 辅导立规(⚡-1)</button>
                    <button onclick="window.LIFE.accompanyChild('${c.id}','sport')" class="btn btn-ghost btn-xs">⚽ 户外强身(⚡-1)</button>
                    <button onclick="window.LIFE.accompanyChild('${c.id}','talk')" class="btn btn-ghost btn-xs">💬 谈心疏导(⚡-1)</button>
                    <button onclick="window.LIFE.accompanyChild('${c.id}','interest')" class="btn btn-ghost btn-xs">🎨 兴趣科创(¥2千·⚡-1)</button>
                    ${c.age >= 10 ? `<button onclick="window.LIFE.accompanyChild('${c.id}','finance')" class="btn btn-ghost btn-xs">💰 财商独立观(⚡-1)</button>` : ''}
                    ${c.age >= 16 ? `<button onclick="window.LIFE.accompanyChild('${c.id}','career_guide')" class="btn btn-ghost btn-xs">🧭 择业规划(⚡-1)</button>` : ''}
                    <button onclick="window.LIFE.accompanyChild('${c.id}','travel')" class="btn btn-ghost btn-xs">✈️ 亲子看世界(¥5千·⚡-2)</button>
                    ${c.age >= 22 && !c.helpedHouse ? `<button onclick="window.LIFE.helpChildHouse('${c.id}')" class="btn btn-primary btn-xs">🏠 资助婚房(${fmtMoneyShort(roundInt(350000 * s.city.houseMult * 0.75))})</button>` : (c.helpedHouse ? '<span class="badge badge-success">✓ 已资助安家</span>' : '')}
                  </div>
                </div>
              </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderChronicleTab() {
    const s = state, hof = getHallOfFame();
    const sub = s.chronicleSubTab || 'logs';
    const filter = s.logFilter || 'all';

    let body = '';
    if (sub === 'logs') {
      const filteredLogs = s.logs.filter(log => {
        if (filter === 'all') return true;
        if (filter === 'major') return isMajorLog(log);
        if (filter === 'wealth') return ['置业买房', '房产出售', '喜提爱车', '实体投资', '创业启航', '融资捷报', '敲钟上市', '并购退出', '借贷', '债务', '理财', '房产大事', '车产大事', '创业大事'].includes(log.tag);
        if (filter === 'family') return ['脱单啦', '步入婚姻', '离婚', '喜得贵子', '双胞胎', '子女升学', '子女高考', '子女就业', '家有喜事', '含饴弄孙', '代际托举', '家庭', '亲情', '生离死别', '伴侣大事'].includes(log.tag);
        if (filter === 'accident') return ['突发意外', '意外事故', '意外奇遇', '天降横财', '财务预警', '危机考验'].includes(log.tag);
        return true;
      });

      body = `
        <div class="card p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong class="text-sm">📖 完整人生履历（共 ${s.logs.length} 条记录）</strong>
            <div class="subtabs">
              ${[
                ['all', '全部'],
                ['major', '🌟 重大大事'],
                ['wealth', '🏠 房车投资创业'],
                ['family', '❤️ 伴侣子女'],
                ['accident', '⚡ 意外与奇遇']
              ].map(([id, lbl]) => `
                <button onclick="window.LIFE.setLogFilter('${id}')" class="btn btn-sm ${filter === id ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          ${filteredLogs.length === 0 ? `
            <div class="subtle-box p-4 text-center text-xs muted">当前分类下还没有记录，随着人生推进会自动归档在这里。</div>
          ` : `
            <div class="space-y-2">
              ${filteredLogs.map(log => {
                const badgeCls = ['突发意外', '意外事故', '财务预警', '离婚', '生离死别', '危机考验'].includes(log.tag)
                  ? 'badge-error'
                  : (['意外奇遇', '天降横财', '敲钟上市', '成就', '里程碑', '职场晋升'].includes(log.tag) ? 'badge-warning' : 'badge-primary');
                return `
                  <div class="subtle-box p-3 space-y-1 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1 min-w-0">
                        <span class="badge ${badgeCls}">${escapeHtml(log.tag)}</span>
                        <strong class="truncate">${escapeHtml(log.title)}</strong>
                      </div>
                      <span class="muted tabular shrink-0">${log.age}岁 Q${log.quarter}${SEASON_TAG[log.quarter]}</span>
                    </div>
                    <div class="muted leading-relaxed">${escapeHtml(log.text)}</div>
                    ${log.deltas ? `<div class="text-primary font-semibold">${escapeHtml(log.deltas)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    } else if (sub === 'charts') {
      body = `
        <div class="space-y-4">
          <div class="grid grid-chart-split gap-4">
            <div class="card p-4 space-y-2">
              <div class="flex justify-between text-xs"><strong class="text-sm">📈 人生净资产曲线</strong><span class="muted tabular">巅峰 ${fmtMoney(Math.max(calcNetWorth(s), s.flags.peakNetWorth))}</span></div>
              <canvas id="wealth-chart" class="w-full" style="height:200px;display:block;"></canvas>
            </div>
            <div class="card p-4 flex flex-col items-center space-y-2">
              <strong class="text-sm" style="align-self:flex-start;">🕸️ 五维能力雷达</strong>
              <canvas id="radar-chart" width="230" height="200" style="display:block;"></canvas>
            </div>
          </div>

          <div class="card p-4 space-y-3">
            <strong class="text-sm">🏆 人生成就墙（已解锁 ${s.achievements.length} / ${ACHIEVEMENTS.length}）</strong>
            <div class="grid grid-ach gap-2 text-xs">
              ${ACHIEVEMENTS.map(a => {
                const ok = s.achievements.includes(a.id);
                return `<div class="${ok ? 'badge-primary' : 'subtle-box'}" style="padding:10px;border-radius:10px;opacity:${ok ? '1' : '0.58'};"><div class="font-bold">${a.icon} ${a.name}</div><div style="margin-top:4px;opacity:0.86;">${a.desc}</div></div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="card p-4 space-y-2">
          <strong class="text-sm">🏆 历世荣誉殿堂（共 ${hof.length} 世）</strong>
          ${hof.length === 0 ? `<div class="subtle-box p-4 text-center text-xs muted">完成一世人生后，评分与战绩将自动铭刻于此。</div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>姓名/称号</th><th>出身</th><th>享年</th><th>峰值净资产</th><th class="text-right">评分</th></tr></thead>
                <tbody>
                  ${hof.map(r => `<tr><td><strong>${escapeHtml(r.name)}</strong> · <span class="text-primary">${r.title}</span></td><td class="muted">${r.origin}</td><td class="tabular">${r.age}岁</td><td class="tabular">${fmtMoney(r.peakNW)}</td><td class="text-right font-bold tabular text-primary">${r.score}</td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;
    }

    return `
      <div class="space-y-3">
        <div class="subtabs">
          ${[
            ['logs', `📖 人生履历 (${s.logs.length})`],
            ['charts', `📈 图表与成就 (${s.achievements.length}/${ACHIEVEMENTS.length})`],
            ['hof', `🏆 历世荣誉榜 (${hof.length})`]
          ].map(([id, lbl]) => `
            <button onclick="window.LIFE.setChronicleSub('${id}')" class="btn btn-sm ${sub === id ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
          `).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderDeathScreen() {
    const s = state, ev = evaluateLife(s), nw = calcNetWorth(s);
    return `
      <div style="max-width:820px;margin:0 auto;" class="space-y-4 fade-in">
        <div class="card p-5 space-y-4">
          <div class="flex flex-wrap justify-between items-start gap-3 divider-b">
            <div class="space-y-1">
              <span class="badge badge-warning">人生落幕 · 盖棺定论</span>
              <h1 class="text-2xl font-extrabold" style="margin:4px 0;">${escapeHtml(s.name)}的一生（享年 ${s.age} 岁）</h1>
              <div class="text-sm muted">${escapeHtml(s.flags.deathReason)}</div>
            </div>
            <div class="subtle-box px-3 py-2 text-center" style="min-width:130px;">
              <div class="text-xs muted">步行街人生评分</div>
              <div class="text-3xl font-extrabold tabular text-primary">${ev.score}<span class="text-xs muted">/10</span></div>
              <div class="text-xs font-bold">${ev.title}</div>
            </div>
          </div>
          <div class="subtle-box p-3 text-sm leading-relaxed">
            <strong class="text-primary">💬 JR 高亮锐评：</strong>${ev.jrComment}
          </div>
          <div class="grid grid-auto-2 gap-2 text-xs">
            <div class="subtle-box p-3"><div class="muted">出身与定居城市</div><strong class="text-sm">${s.city.name}·${s.origin.label}</strong></div>
            <div class="subtle-box p-3"><div class="muted">巅峰 / 终局净资产</div><strong class="text-sm tabular text-primary">${fmtMoney(ev.peakNW)}</strong> <span class="muted">（终局 ${fmtMoney(nw)}）</span></div>
            <div class="subtle-box p-3"><div class="muted">学历与职位</div><strong class="text-sm">${s.education.level} · ${s.career.title}</strong></div>
            <div class="subtle-box p-3"><div class="muted">家庭与传承</div><strong class="text-sm">${s.children.length}子女 · ${s.assets.houses.length}套房 · ${s.achievements.length}成就</strong></div>
            ${s.body ? `<div class="subtle-box p-3"><div class="muted">巅峰身高 / 峰值颜值</div><strong class="text-sm tabular">${(s.body.peakHeight || s.body.height).toFixed(1)}cm · 峰值颜值 ${s.body.peakLooks || s.body.looks}</strong> <span class="muted">（终局 ${s.body.weight.toFixed(1)}kg）</span></div>` : ''}
            ${s.lottery ? `<div class="subtle-box p-3"><div class="muted">生活休闲与彩运</div><strong class="text-sm tabular">休闲 ${s.daily ? (s.daily.totalCount || 0) : 0}次 · 购彩最高中 ${s.lottery.bestWin > 0 ? fmtMoneyShort(s.lottery.bestWin) : '未中大奖'}</strong></div>` : ''}
          </div>
          <div class="grid grid-chart-split gap-3">
            <div class="subtle-box p-3"><div class="text-xs font-bold mb-2">一生财富走势</div><canvas id="wealth-chart" class="w-full" style="height:200px;display:block;"></canvas></div>
            <div class="subtle-box p-3 flex flex-col items-center"><div class="text-xs font-bold mb-2" style="align-self:flex-start;">终局五维</div><canvas id="radar-chart" width="230" height="200" style="display:block;"></canvas></div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button onclick="window.LIFE.openSaveModal()" class="btn btn-ghost">📂 读取历史存档回溯</button>
            <button onclick="window.LIFE.restartFresh()" class="btn btn-primary btn-lg flex-1">🔄 喝下孟婆汤 · 重开新的一世！</button>
          </div>
        </div>
      </div>
    `;
  }

  let _savedModalScrollY = 0;
  let _modalLocked = false;
  function setModalLock(locked) {
    const html = document.documentElement;
    const body = document.body;
    if (!body || !body.classList) return;
    if (locked) {
      if (!_modalLocked) {
        _savedModalScrollY = (typeof window !== 'undefined' && window.scrollY) ? window.scrollY : 0;
        _modalLocked = true;
        if (html && html.classList) html.classList.add('modal-open');
        body.classList.add('modal-open');
        if (body.style) {
          body.style.position = 'fixed';
          body.style.top = `-${_savedModalScrollY}px`;
          body.style.left = '0';
          body.style.right = '0';
          body.style.width = '100%';
        }
      }
    } else if (_modalLocked) {
      _modalLocked = false;
      if (html && html.classList) html.classList.remove('modal-open');
      body.classList.remove('modal-open');
      if (body.style) {
        body.style.position = '';
        body.style.top = '';
        body.style.left = '';
        body.style.right = '';
        body.style.width = '';
      }
      if (typeof window !== 'undefined' && window.scrollTo) {
        window.scrollTo(0, _savedModalScrollY);
      }
    }
  }

  // -------------------- 6槽位存取档 + 跨设备存档码弹窗 --------------------
  function openSaveModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    setModalLock(true);
    const slots = getSaveSlots();
    const hasCur = Boolean(state && state.phase === 'playing');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in">
          <div class="modal-head flex items-center justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-base font-bold" style="margin:0;">💾 存档 / 读档中心</h3>
              <div class="text-xs muted">支持 6 槽位本地存档与免 VPN 存档码同步</div>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm shrink-0">关闭</button>
          </div>

          ${hasCur ? `
            <div class="subtle-box p-2.5 space-y-1.5 text-xs">
              <div class="font-bold">当前：${escapeHtml(state.name)} · ${state.age}岁 ${QUARTERS[state.quarter]} · ${fmtMoney(calcNetWorth(state))}</div>
              <input id="save-note-input" class="input" maxlength="22" placeholder="可选备注（如：18岁高考前 / 30岁创业前）" />
            </div>
          ` : ''}

          <div class="save-slot-grid text-xs">
            ${slots.map((slot, idx) => `
              <div class="subtle-box save-slot-card">
                <div>
                  <div class="flex justify-between items-center gap-1">
                    <span class="badge badge-primary">槽位 ${idx + 1}</span>
                    <span class="muted truncate" style="font-size:11px;">${slot ? slot.savedAt : '空闲'}</span>
                  </div>
                  ${slot ? `
                    <div class="font-bold mt-1 truncate">${escapeHtml(slot.note)}</div>
                    <div class="muted tabular truncate" style="font-size:11px;">${escapeHtml(slot.summary.name)} · ${slot.summary.age}岁Q${slot.summary.quarter} · ${fmtMoney(slot.summary.netWorth)}</div>
                  ` : `<div class="muted mt-1.5" style="font-size:11px;">${hasCur ? '空槽位，可存入进度' : '暂无本地存档'}</div>`}
                </div>
                ${(hasCur || slot) ? `
                  <div class="flex gap-1">
                    ${hasCur ? `<button onclick="window.LIFE.saveToSlot(${idx})" class="btn btn-primary btn-xs flex-1">${slot ? '覆盖' : '存入'}</button>` : ''}
                    ${slot ? `<button onclick="window.LIFE.loadFromSlot(${idx})" class="btn btn-ghost btn-xs flex-1">读取</button><button onclick="window.LIFE.deleteSlot(${idx})" class="btn btn-danger btn-xs">删</button>` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>

          <div class="divider-t space-y-2 text-xs">
            <div class="font-bold">📱 跨手机同步（存档码 / JSON · 免 VPN）</div>
            <textarea id="save-code-box" rows="2" class="input" placeholder="点「复制存档码」生成，或粘贴另一台手机的 RJ100:... 存档码后导入"></textarea>
            <div class="flex flex-wrap gap-1.5">
              ${hasCur ? `<button onclick="window.LIFE.copySaveCode()" class="btn btn-primary btn-sm">📋 复制存档码</button>` : ''}
              <button onclick="window.LIFE.importSaveCode()" class="btn btn-ghost btn-sm">📥 粘贴读档</button>
              ${hasCur ? `<button onclick="window.LIFE.exportJsonFile()" class="btn btn-ghost btn-sm">导出 JSON</button>` : ''}
              <label class="btn btn-ghost btn-sm" style="cursor:pointer;">导入 JSON<input type="file" accept=".json,application/json" style="display:none;" onchange="window.LIFE.importJsonFile(this)" /></label>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function openCareerModal() {
    const s = state, root = document.getElementById('modal-root');
    if (!root) return;
    setModalLock(true);
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in">
          <div class="modal-head flex items-center justify-between gap-2">
            <div><h3 class="text-base font-bold" style="margin:0;">🔄 职业赛道转换大厅</h3><div class="text-xs muted">跨行转轨按当前学历能力重新定级</div></div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm shrink-0">关闭</button>
          </div>
          <div class="grid grid-auto-2 gap-3 text-xs">
            ${Object.values(CAREER_TRACKS).map(tr => {
              const isCur = s.career.trackId === tr.id;
              const needHighEdu = tr.id === 'research' && s.education.degreeRank < 7 && s.stats.intellect < 78;
              return `
                <div class="subtle-box p-3 flex flex-col justify-between gap-2">
                  <div>
                    <div class="flex justify-between"><strong class="text-sm">${tr.icon} ${tr.name}</strong>${isCur ? '<span class="badge badge-success">当前</span>' : ''}</div>
                    <div class="muted leading-relaxed mt-1">${tr.desc}</div>
                    <div class="muted mt-1">稳定 ${tr.stability} · 压力 ${tr.stress} · 养老金 ${Math.round(tr.pensionRate * 100)}%</div>
                  </div>
                  <button onclick="window.LIFE.switchCareer('${tr.id}')" ${isCur || needHighEdu ? 'disabled' : ''} class="btn ${isCur ? 'btn-ghost' : 'btn-primary'} btn-sm w-full">${isCur ? '已在职' : (needHighEdu ? '需985/硕博或智力≥78' : '转入该赛道')}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function openAssetModal(type, id) {
    if (!state) return;
    ensureV22State(state);
    const root = document.getElementById('modal-root');
    if (!root) return;
    setModalLock(true);
    const isStock = type === 'stock';
    const item = isStock ? state.finance.stocks.find(x => x.id === id) : state.finance.funds.find(f => f.id === id);
    if (!item) return;
    const price = isStock ? item.price : item.nav;
    const decimals = isStock ? 2 : 3;
    const pos = item.lastChange >= 0;
    const val = roundInt(item.shares * price);
    const pnl = item.shares > 0 ? roundInt(item.shares * (price - item.avgCost)) : 0;
    const pnlPct = item.shares > 0 && item.avgCost > 0 ? ((price - item.avgCost) / item.avgCost * 100) : 0;
    const locked = state.age < 16;
    const relIntel = (state.finance.marketIntel || []).filter(i => i.targetType === type && i.targetId === id);
    const proFee = getProVerifyFee(state);
    const tradeFn = isStock ? 'tradeStock' : 'tradeFund';

    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in">
          <div class="modal-head flex items-start justify-between gap-2">
            <div>
              <div class="flex flex-wrap items-center gap-1">
                <h3 class="text-lg font-extrabold" style="margin:0;">${escapeHtml(item.name)}</h3>
                ${isStock ? `<span class="badge badge-muted">${item.code}</span><span class="badge badge-primary">${item.sector}</span>` : `<span class="badge badge-primary">${item.risk}</span>`}
              </div>
              <div class="text-xs muted mt-1">${escapeHtml(item.desc)}</div>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm shrink-0">关闭</button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-baseline gap-2 tabular">
              <span class="text-2xl font-extrabold" style="color:${pos ? 'var(--error)' : 'var(--success)'}">${isStock ? '¥' : ''}${price.toFixed(decimals)}</span>
              <span class="${pos ? 'pill-up' : 'pill-down'}">${pos ? '▲ +' : '▼ '}${(item.lastChange * 100).toFixed(2)}%</span>
            </div>
            <div class="text-xs muted tabular">可用现金 <strong style="color:var(--fg)">${fmtMoney(state.finance.cash)}</strong></div>
          </div>

          <div class="subtle-box p-3">
            <div class="flex justify-between text-xs muted mb-2">
              <span>近期价格/净值走势（${item.history.length} 交易周期）</span>
              <span class="tabular">最高 ${Math.max(...item.history).toFixed(decimals)} / 最低 ${Math.min(...item.history).toFixed(decimals)}</span>
            </div>
            <canvas id="asset-detail-chart" class="w-full" style="height:190px;display:block;"></canvas>
          </div>

          <div class="grid grid-3 gap-2 text-xs tabular">
            <div class="subtle-box p-2">
              <div class="muted">当前持仓</div>
              <strong>${isStock ? `${item.shares} 股` : fmtMoney(val)}</strong>
              ${isStock ? `<div class="muted">${fmtMoney(val)}</div>` : ''}
            </div>
            <div class="subtle-box p-2">
              <div class="muted">持仓成本 / 浮盈</div>
              <strong style="color:${pnl >= 0 ? 'var(--error)' : 'var(--success)'}">${item.shares > 0 ? `${pnl >= 0 ? '+' : ''}${fmtMoneyShort(pnl)} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)` : '暂未持仓'}</strong>
              ${item.shares > 0 ? `<div class="muted">均价 ${item.avgCost.toFixed(decimals)}</div>` : ''}
            </div>
            <div class="subtle-box p-2">
              <div class="muted">${isStock ? '估值与股息' : '波动与属性'}</div>
              <strong>${isStock ? (item.pe > 0 ? `PE ${item.pe} · 息${(item.div * 100).toFixed(1)}%` : '题材妖股 · 无息') : `${item.risk}`}</strong>
              <div class="muted">${item.antiCycle ? '逆周期避险' : `贝塔系数 ${item.beta}`}</div>
            </div>
          </div>

          ${relIntel.length ? `
            <div class="space-y-2 text-xs">
              ${relIntel.map(inf => `
                <div class="intel-card ${inf.status === 'verified_pro' ? (inf.guessedTruth === null ? 'intel-bull' : (inf.guessedTruth ? 'intel-true' : 'intel-fake')) : (inf.dir === 'bull' ? 'intel-bull' : 'intel-bear')}">
                  <div class="flex flex-wrap items-center gap-1">
                    <span class="${inf.dir === 'bull' ? 'pill-up' : 'pill-down'}">${inf.dir === 'bull' ? '🔥 今日利好传闻' : '❄️ 今日利空预警'}</span>
                    <span class="badge badge-muted">${escapeHtml(inf.source)}</span>
                  </div>
                  <div class="font-bold">${escapeHtml(inf.headline)}</div>
                  <div class="muted">${escapeHtml(inf.detail)}</div>
                  ${inf.verifyNote ? `<div class="subtle-box px-3 py-2 font-semibold" style="background:var(--card);">${escapeHtml(inf.verifyNote)}</div>` : ''}
                  <div class="flex flex-wrap gap-1">
                    ${inf.status === 'unverified' ? `<button onclick="window.LIFE.verifyIntel('${inf.id}','free'); window.LIFE.openAssetModal('${type}','${id}')" class="btn btn-ghost btn-sm">🧠 散户自判 (免费·22~42%)</button>` : ''}
                    ${inf.status !== 'verified_pro' ? `<button onclick="window.LIFE.verifyIntel('${inf.id}','pro'); window.LIFE.openAssetModal('${type}','${id}')" class="btn btn-primary btn-sm">🔍 付费机构尽调 (${fmtMoneyShort(proFee)} · 约38~56%)</button>` : `<span class="badge badge-primary">📋 已购研报 (把握~${inf.confidence || 46}%)</span>`}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div class="space-y-1 text-xs">
            <div class="muted">${locked ? `🔒 需满16岁才可开通账户${isStock ? '买入个股' : '申购基金'}（未满16岁可先在银行存压岁钱）` : '快捷下单（买入按当前可用现金比例，卖出按当前持仓比例）：'}</div>
            <div class="trade-grid">
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.15); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy">${locked ? '16岁买' : '买15%'}</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.35); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy">买35%</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.99); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy-strong">全仓梭哈</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','sell',0.5); window.LIFE.openAssetModal('${type}','${id}')" ${item.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">卖出一半</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','sell',1); window.LIFE.openAssetModal('${type}','${id}')" ${item.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">全部清仓</button>
            </div>
          </div>
        </div>
      </div>
    `;
    requestAnimationFrame(() => drawAssetDetailChart(item.history, pos, item.shares > 0.001 ? item.avgCost : 0, decimals));
  }

  function confirmRestart() {
    if (!state || state.phase !== 'playing') { window.LIFE.restartFresh(); return; }
    const root = document.getElementById('modal-root');
    if (!root) { window.LIFE.restartFresh(); return; }
    setModalLock(true);
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in" style="max-width:380px;">
          <h3 class="text-base font-bold" style="margin:0;">确定重开一世？</h3>
          <p class="text-xs muted leading-relaxed" style="margin:0;">当前「${escapeHtml(state.name)}」（${state.age}岁 · 净资产 ${fmtMoney(calcNetWorth(state))}）将返回开局页面。建议先点击「存取档」留个备份！</p>
          <div class="flex justify-end gap-2">
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm">取消</button>
            <button onclick="window.LIFE.openSaveModal()" class="btn btn-ghost btn-sm">先去存档</button>
            <button onclick="window.LIFE.closeModal(); window.LIFE.restartFresh()" class="btn btn-primary btn-sm">确定重开</button>
          </div>
        </div>
      </div>
    `;
  }

  function openYearSummaryModal() {
    if (!state || !state.flags || !state.flags.lastYearReport) return;
    const yr = state.flags.lastYearReport;
    const root = document.getElementById('modal-root');
    if (!root) return;
    setModalLock(true);

    const fmtSignedYuan = (n) => {
      const v = roundInt(n || 0);
      if (v === 0) return '<span class="muted tabular">0</span>';
      const cls = v > 0 ? 'ys-pos' : 'ys-neg';
      return `<span class="${cls} tabular">${v > 0 ? '+' : '-'}${Math.abs(v).toLocaleString('zh-CN')}</span>`;
    };
    const fmtNegYuan = (n) => {
      const v = Math.abs(roundInt(n || 0));
      if (v === 0) return '<span class="muted tabular">-0</span>';
      return `<span class="ys-neg tabular">-${v.toLocaleString('zh-CN')}</span>`;
    };
    const d = yr.delta || {};
    const fmtStatDiff = (v, unit = '', fixed = false) => {
      if (!v || Math.abs(v) < 0.05) return '<span class="muted">无变化</span>';
      const pos = v > 0;
      const cls = pos ? 'ys-pos' : 'ys-neg';
      return `<span class="${cls} tabular">${pos ? '+' : ''}${fixed ? v.toFixed(1) : v}${unit}</span>`;
    };

    const ledgerRows = [
      ['全年收入', fmtSignedYuan(yr.income || 0)],
      ['生活与日常支出', fmtNegYuan(yr.livingExpense !== undefined ? yr.livingExpense : (yr.expense || 0))],
      ['房贷车贷 / 债务偿还', fmtNegYuan(yr.loanPay || 0)],
      ['股基已实现盈亏', fmtSignedYuan(yr.realizedInvest || 0)],
      ['基金持仓浮动', fmtSignedYuan(yr.fundFloat || 0)],
      ['股票持仓浮动', fmtSignedYuan(yr.stockFloat || 0)],
      ['实体与创业浮动', fmtSignedYuan(yr.projectFloat || 0)],
      ['房产与车产浮动', fmtSignedYuan(yr.assetFloat || 0)]
    ];
    if (yr.lotteryNet) ledgerRows.push(['幸运彩票净盈亏', fmtSignedYuan(yr.lotteryNet)]);

    const highlights = Array.isArray(yr.highlights) ? yr.highlights : [];
    const kids = Array.isArray(yr.childrenSummary) ? yr.childrenSummary : [];

    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box year-modal space-y-3 fade-in">
          <div class="modal-head divider-b" style="padding-bottom:10px;align-items:flex-start;">
            <div>
              <span class="badge badge-primary">${yr.year} 年收官账本</span>
              <h2 class="text-xl font-extrabold" style="margin:4px 0 2px;">第 ${yr.age} 岁 · 年度总结</h2>
              <div class="text-xs muted">这一年的账，这一年的成长与心情</div>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-xs shrink-0">✕ 关闭</button>
          </div>

          <!-- 全年收支与资产明细 -->
          <div class="ys-ledger text-xs">
            ${ledgerRows.map(([k, valHtml]) => `
              <div class="ys-row">
                <span class="muted">${k}</span>
                <strong class="text-sm">${valHtml}</strong>
              </div>
            `).join('')}
            <div class="ys-row ys-total">
              <strong>全年总盈亏（净资产变动）</strong>
              <strong class="text-base">${fmtSignedYuan(yr.nwDiff || 0)}</strong>
            </div>
            <div class="ys-row">
              <span class="muted">年末手头现金</span>
              <strong class="tabular text-sm ${(yr.endCash || 0) < 0 ? 'ys-neg' : ''}">${roundInt(yr.endCash !== undefined ? yr.endCash : state.finance.cash).toLocaleString('zh-CN')} 元</strong>
            </div>
            <div class="ys-row">
              <span class="muted">年末总净资产</span>
              <strong class="tabular text-sm text-primary">${roundInt(yr.netWorth || 0).toLocaleString('zh-CN')} 元</strong>
            </div>
            <div class="ys-row">
              <span class="muted">心态变化</span>
              <strong class="text-sm">${fmtStatDiff(d.mood || 0)}</strong>
            </div>
          </div>

          <!-- 全年身体与五维成长变化 -->
          <div class="subtle-box p-3 space-y-2 text-xs">
            <div class="font-bold">🧬 这一年的成长与属性变化</div>
            <div class="grid grid-2 gap-2 tabular">
              <div><span class="muted">身高：</span>${yr.startHeight ? `${yr.startHeight.toFixed(1)}→${yr.endHeight.toFixed(1)}cm` : `${state.body.height.toFixed(1)}cm`} ${d.height ? fmtStatDiff(d.height, 'cm', true) : ''}</div>
              <div><span class="muted">体重：</span>${yr.startWeight ? `${yr.startWeight.toFixed(1)}→${yr.endWeight.toFixed(1)}kg` : `${state.body.weight.toFixed(1)}kg`} ${d.weight ? fmtStatDiff(d.weight, 'kg', true) : ''}</div>
              <div><span class="muted">颜值：</span>${fmtStatDiff(d.looks || 0)} <span class="muted">· 体能：</span>${fmtStatDiff(d.fitScore || 0)}</div>
              <div><span class="muted">当前体型：</span><strong>${escapeHtml(yr.bodyShape || getBodyShape(state).label)}</strong></div>
              <div><span class="muted">锻炼度：</span>${state.body.exercise ?? 50} ${fmtStatDiff(d.exercise || 0)}</div>
              <div><span class="muted">饮食度：</span>${state.body.diet ?? 60} ${fmtStatDiff(d.diet || 0)}</div>
            </div>
            <div class="flex flex-wrap gap-2 pt-1 tabular">
              <span>健康 ${fmtStatDiff(d.health || 0)}</span>
              <span>智力 ${fmtStatDiff(d.intellect || 0)}</span>
              <span>情商 ${fmtStatDiff(d.eq || 0)}</span>
              <span>魅力 ${fmtStatDiff(d.charm || 0)}</span>
              <span>心态 ${fmtStatDiff(d.mood || 0)}</span>
              <span>精力 ${fmtStatDiff(d.energy || 0)}</span>
            </div>
          </div>

          <!-- 这一年发生了什么（重大事件 / 家庭变故 / 抉择） -->
          <div class="subtle-box p-3 space-y-2 text-xs">
            <div class="font-bold">📌 这一年发生了什么（重点变故与抉择）</div>
            ${highlights.length > 0 ? `
              <div class="space-y-1.5">
                ${highlights.map(h => `
                  <div class="leading-relaxed">
                    <span class="badge ${h.isMajor ? 'badge-warning' : 'badge-muted'}" style="font-size:10.5px;padding:0 5px;">${escapeHtml(h.tag)}</span>
                    <strong>${escapeHtml(h.title)}</strong>
                    <span class="muted"> — ${escapeHtml(h.text)}</span>
                    ${h.deltas ? `<span class="text-primary font-semibold"> (${escapeHtml(h.deltas)})</span>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : `<div class="muted">平平安安、稳扎稳打度过了充实的一年。</div>`}
          </div>

          <!-- 伴侣、孩子与父母近况（贴合参考图底部细节） -->
          <div class="space-y-1 text-xs muted leading-relaxed px-1">
            ${kids.length > 0 ? `
              <div><strong style="color:var(--fg);">孩子：</strong>${kids.map(c => `${escapeHtml(c.name)} ${c.age}岁（${c.age >= 22 && c.careerTitle ? escapeHtml(c.careerTitle) : `学业 ${c.intellect}`} · 心情 ${c.happiness}）`).join('；')}</div>
            ` : ''}
            ${yr.partnerSummary ? `
              <div><strong style="color:var(--fg);">${yr.partnerSummary.status === 'married' ? '配偶' : '伴侣'}：</strong>${escapeHtml(yr.partnerSummary.name)} ${yr.partnerSummary.age}岁（感情 ${yr.partnerSummary.affection}/100）</div>
            ` : ''}
            ${yr.parentsSummary && (yr.parentsSummary.fatherAlive || yr.parentsSummary.motherAlive) ? `
              <div><strong style="color:var(--fg);">父母：</strong>${yr.parentsSummary.fatherAlive ? `父 ${yr.parentsSummary.fatherAge}岁` : '父已故'} / ${yr.parentsSummary.motherAlive ? `母 ${yr.parentsSummary.motherAge}岁` : '母已故'}（亲密 ${yr.parentsSummary.relation}）</div>
            ` : ''}
          </div>

          <button onclick="window.LIFE.closeModal()" class="btn ys-continue-btn w-full">
            继续迈入第 ${yr.nextAge || (yr.age + 1)} 岁 →
          </button>
        </div>
      </div>
    `;
  }

  function openIncidentModal(inc) {
    if (!inc) return;
    const root = document.getElementById('modal-root');
    if (!root) return;
    setModalLock(true);
    const isGood = Boolean(inc.good);
    const pct = isGood ? 100 : (inc.impact && inc.impact.includes('父母家底') ? 85 : 90);
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3" style="max-width:440px;">
          <div class="modal-head flex items-center justify-between gap-2">
            <div>
              <span class="badge ${isGood ? 'badge-success' : 'badge-error'}">${isGood ? '✨ 本季奇遇' : '⚠️ 突发事件处理'}</span>
              <h3 class="text-base font-bold mt-1" style="margin-bottom:0;">${escapeHtml(inc.title || '突发情况')}</h3>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm shrink-0">关闭</button>
          </div>
          <div class="subtle-box p-3 text-xs leading-relaxed">
            <strong>📋 发生情况：</strong>${escapeHtml(inc.text || '')}
          </div>
          <div class="subtle-box p-3 text-xs space-y-1.5">
            <div><strong>🛠️ 处理方案：</strong>${isGood ? '顺势接住好运与收获' : (state.age < 18 ? '由父母及家庭第一时间兜底处置' : '已按当前状态完成应急处置')}</div>
            <div><strong>📊 结算结果：</strong><strong class="${isGood ? 'text-success' : 'text-error'}">${escapeHtml(inc.impact || '无额外损失')}</strong></div>
            <div class="pt-1">
              <div class="flex justify-between muted mb-1"><span>事件处理完成度</span><strong class="tabular">${pct}%</strong></div>
              <div class="bar-track" style="margin-top:0;"><div class="bar-fill" style="width:${pct}%;background:${isGood ? 'var(--success)' : 'var(--primary)'};"></div></div>
            </div>
          </div>
          <button onclick="window.LIFE.closeModal()" class="btn btn-primary w-full">知道了，继续人生 →</button>
        </div>
      </div>
    `;
  }

  function closeModal() { setModalLock(false); const r = document.getElementById('modal-root'); if (r) r.innerHTML = ''; }

  function switchCareer(trackId) {
    if (!state || state.phase !== 'playing') return;
    enterCareer(state, trackId, Math.max(0, Math.min(2, Math.floor(state.career.level * 0.6))));
    addLog(state, '职业转轨', `跳槽转入「${state.career.trackName}」`, `新职务：${state.career.title}，季薪 ${fmtMoney(state.career.quarterlySalary)}。`);
    showToast(`已成功转入「${state.career.trackName}」！`, 'success');
    closeModal(); autoSave(state); render();
  }

  // =========================================================================
  // 13. 控制器导出与初始化
  // =========================================================================
  window.LIFE = {
    getCash: () => state ? state.finance.cash : 0,
    getDemand: () => state ? state.finance.demandDeposit : 0,
    toggleTheme,
    setBirthMode: (m) => { birthMode = m; render(); },
    rerollBirth: () => {
      rerollCount += 1;
      draftBirth = generateDraftBirth(null, draftBirth ? draftBirth.gender : '男');
      render();
    },
    updateDraftName: (val) => { if (draftBirth && val.trim()) draftBirth.name = val.trim().slice(0, 10); },
    updateDraftGender: (g) => {
      if (!draftBirth) draftBirth = generateDraftBirth(null, g);
      draftBirth.gender = g;
      draftBirth.name = randomFullName(g);
      draftBirth.adultHeightPot = g === '男' ? randInt(167, 190) : randInt(155, 176);
      render();
    },
    pickCustomCity: (key) => {
      draftBirth = buildDraftFromConfig({
        name: draftBirth.name, gender: draftBirth.gender, birthYear: draftBirth.birthYear,
        cityKey: key, originKey: draftBirth.origin.key,
        talentIds: draftBirth.talents.map(t => t.id), customStats: draftBirth.stats
      });
      render();
    },
    pickCustomOrigin: (key) => {
      draftBirth = buildDraftFromConfig({
        name: draftBirth.name, gender: draftBirth.gender, birthYear: draftBirth.birthYear,
        cityKey: draftBirth.city.key, originKey: key,
        talentIds: draftBirth.talents.map(t => t.id), customStats: draftBirth.stats
      });
      render();
    },
    toggleCustomTalent: (id) => {
      const ids = draftBirth.talents.map(t => t.id);
      if (ids.includes(id)) {
        if (ids.length <= 1) return showToast('至少保留 1 项天赋', 'warning');
        draftBirth.talents = draftBirth.talents.filter(t => t.id !== id);
      } else {
        const t = TALENTS.find(x => x.id === id);
        if (!t) return;
        if (draftBirth.talents.length >= 2) draftBirth.talents.shift();
        draftBirth.talents.push(t);
      }
      render();
    },
    setCustomStat: (k, val) => {
      if (!draftBirth) return;
      draftBirth.stats[k] = clamp(roundInt(Number(val)), 20, 68);
      render();
    },
    startNewGame: () => {
      const nameEl = document.getElementById('birth-name');
      if (nameEl && nameEl.value.trim()) draftBirth.name = nameEl.value.trim().slice(0, 10);
      state = createGameFromDraft(draftBirth);
      window.scrollTo(0, 0);
      render();
    },
    resumeSave: () => {
      const saved = loadAutoSave();
      if (saved) { state = hydrateLoadedState(saved); render(); }
    },
    confirmRestart,
    restartFresh: () => { state = null; draftBirth = generateDraftBirth(); rerollCount = 0; render(); },
    setTab: (id) => {
      if (!state) return;
      state.tab = id;
      render();
      if (id !== 'main' && typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 768) {
        const m = document.getElementById('main-content');
        if (m && typeof m.scrollIntoView === 'function') m.scrollIntoView({ behavior: 'auto', block: 'start' });
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, 0);
      }
    },
    setFinanceSub: (id) => { if (state) { state.financeSubTab = id; render(); } },
    setShopSub: (id) => { if (state) { state.shopSubTab = id; render(); } },
    setChronicleSub: (id) => { if (state) { state.chronicleSubTab = id; render(); } },
    setLogFilter: (f) => { if (state) { state.logFilter = f; render(); } },
    setStockFilter: (f) => { if (state) { state.stockFilter = f; render(); } },
    setFundFilter: (f) => { if (state) { state.fundFilter = f; render(); } },
    setEntityFilter: (f) => { if (state) { state.entityFilter = f; render(); } },
    setStartupFilter: (f) => { if (state) { state.startupFilter = f; render(); } },
    setDailyFilter: (f) => { if (state) { state.dailyFilter = f; render(); } },
    jumpTo: (tab, sub) => {
      if (!state) return;
      state.tab = tab;
      if (tab === 'finance' && sub) state.financeSubTab = sub;
      if (tab === 'shop' && sub) state.shopSubTab = sub;
      if (tab === 'chronicle' && sub) state.chronicleSubTab = sub;
      render();
      if (tab !== 'main' && typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 768) {
        const m = document.getElementById('main-content');
        if (m && typeof m.scrollIntoView === 'function') m.scrollIntoView({ behavior: 'auto', block: 'start' });
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, 0);
      }
    },
    choose: (idx) => executeChoice(idx),
    fastForwardYear,
    fastForwardToMilestone,
    depositDemand, withdrawDemand, buyTermDeposit, withdrawTermDeposit, takeLoan, repayLoanFull,
    verifyIntel, pulseMarketDay, openAssetModal,
    tradeFund, tradeStock, buyEntity, setEntityStrategy, upgradeEntity, sellEntity,
    launchStartup, ventureAction,
    buyHouse, toggleHouseRent, sellHouse, buyCar, sellCar, buyLifestyleItem,
    doDailyActivity, rerollLuckyNums, buyScratchCard, playLottoDraw, betSportsMatch,
    refreshMatch: refreshMatchCandidates, pursue: pursueCandidate, partnerInteract, visitParents,
    setChildStyle: setChildEduStyle, accompanyChild, helpChildHouse,
    openSaveModal, saveToSlot, loadFromSlot, deleteSlot, copySaveCode, importSaveCode, exportJsonFile, importJsonFile, interactRelation,
    resignJob, toggleParentsLiveIn, adviseParents, probeFamilyAssets, askParentsAssets, requestManageFamilyAssets, withdrawFamilyAssets, hireNanny, fireNanny, hireChef, fireChef, hairCare: hairCareAction, openIncidentModal, toggleAnnualPace,
    openCareerModal, openYearSummary: openYearSummaryModal, closeModal, switchCareer,
    __debugState: () => state
  };

  window.addEventListener('resize', () => { if (state && (state.tab === 'chronicle' || state.phase === 'dead')) drawCharts(); });

  initTheme();
  draftBirth = generateDraftBirth();
  render();
})();
