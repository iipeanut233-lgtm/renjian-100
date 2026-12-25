(() => {
  'use strict';

  const APP_VERSION = 'v2.2.1';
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
      fatherJobs: ['务农/建筑零工', '货车司机', '乡镇维修工'],
      motherJobs: ['务农操持家务', '服装厂女工', '保洁/帮厨'],
      annualIncome: [32000, 58000], familyAssets: [20000, 80000],
      supportLevel: 38, collegeAllowance: 1800, marriageAid: 30000,
      statBonus: { health: 6, intellect: 0, eq: 3, charm: -2, mood: -2 },
      desc: '家境清寒，父母省吃俭用供你读书，早早懂得生活不易。'
    },
    {
      key: 'working', label: '普通工薪', badge: '踏实温饱', weight: 30,
      fatherJobs: ['国企技术工人', '普通公司职员', '物流调度员'],
      motherJobs: ['超市会计', '工厂质检员', '社区窗口职员'],
      annualIncome: [85000, 150000], familyAssets: [180000, 480000],
      supportLevel: 60, collegeAllowance: 4200, marriageAid: 150000,
      statBonus: { health: 3, intellect: 2, eq: 2, charm: 0, mood: 2 },
      desc: '最典型的中国普通家庭，虽无大富大贵，但三餐四季安稳温暖。'
    },
    {
      key: 'middle', label: '城市中产', badge: '稳健托举', weight: 24,
      fatherJobs: ['事业单位科长', '大型企业部门经理', '资深工程师'],
      motherJobs: ['重点中学教师', '银行客户经理', '三甲医院护士长'],
      annualIncome: [240000, 420000], familyAssets: [1200000, 3200000],
      supportLevel: 76, collegeAllowance: 7500, marriageAid: 500000,
      statBonus: { health: 4, intellect: 6, eq: 4, charm: 3, mood: 4 },
      desc: '父母体面稳重，高度重视教育投入，能为你的起跑线垫上厚砖。'
    },
    {
      key: 'scholar', label: '书香门第', badge: '学识传承', weight: 12,
      fatherJobs: ['大学教授', '研究院高级研究员', '主任医师'],
      motherJobs: ['高校副教授', '资深编辑/作家', '重点校教研员'],
      annualIncome: [260000, 480000], familyAssets: [1500000, 3600000],
      supportLevel: 74, collegeAllowance: 7000, marriageAid: 450000,
      statBonus: { health: 1, intellect: 12, eq: 4, charm: 4, mood: 4 },
      desc: '满屋藏书、谈吐清雅，从小耳濡目染让你在求学路上自带光环。'
    },
    {
      key: 'merchant', label: '商贾小康', badge: '经商血脉', weight: 11,
      fatherJobs: ['民营工厂老板', '区域建材贸易商', '连锁餐饮创始人'],
      motherJobs: ['公司财务总监', '外贸合伙人', '商业地产投资人'],
      annualIncome: [550000, 1200000], familyAssets: [4500000, 12000000],
      supportLevel: 82, collegeAllowance: 13000, marriageAid: 1200000,
      statBonus: { health: 3, intellect: 3, eq: 10, charm: 6, mood: 5 },
      desc: '饭桌上聊的都是现金流与生意经，家里有底气支持你折腾创业。'
    },
    {
      key: 'tycoon', label: '豪门世家', badge: 'SSR·罗马出生', weight: 5,
      fatherJobs: ['上市集团董事长', '跨国资本合伙人', '地产与实业掌舵人'],
      motherJobs: ['家族办公室掌管人', '知名艺术基金会理事', '国际品牌投资人'],
      annualIncome: [2500000, 8000000], familyAssets: [35000000, 120000000],
      supportLevel: 88, collegeAllowance: 35000, marriageAid: 5000000,
      statBonus: { health: 6, intellect: 7, eq: 9, charm: 10, mood: 6 },
      desc: '别人奋斗的终点只是你的起跑线，但家族聚光灯也伴随着更高期待。'
    }
  ];

  const TALENTS = [
    { id: 'exam_king', name: '做题家基因', rarity: 'R', desc: '考试发挥稳定，学业智力成长 +25%', effects: { intellect: 6, studyMult: 1.25 } },
    { id: 'iron_body', name: '铁打体格', rarity: 'R', desc: '精力充沛，生病衰老损耗降低，长寿底子极佳', effects: { health: 10, healthDecayMult: 0.72 } },
    { id: 'social_butterfly', name: '天生社牛', rarity: 'R', desc: '职场晋升、谈生意、相亲成功率全面提升', effects: { eq: 9, charm: 4 } },
    { id: 'stock_sense', name: '盘感奇才', rarity: 'SR', desc: '对资本风向异常敏锐，股基胜率隐性提升', effects: { intellect: 3, investLuck: 0.025 } },
    { id: 'good_looks', name: '颜值即正义', rarity: 'R', desc: '气质出众，婚恋相亲和自媒体路线自带红利', effects: { charm: 12, eq: 2 } },
    { id: 'zen_mind', name: '大心脏乐天派', rarity: 'R', desc: '泰山崩于前而色不变，抗压能力拉满', effects: { mood: 10, stressResist: 0.7 } },
    { id: 'business_nose', name: '商业嗅觉', rarity: 'SR', desc: '实体店与创业公司盈利额外 +15%', effects: { eq: 5, bizMult: 1.15 } },
    { id: 'lucky_demolition', name: '拆迁锦鲤', rarity: 'SSR', desc: '命运眷顾，大概率触发老宅拆迁大礼包', effects: { luck: 1, mood: 4 } },
    { id: 'polymath', name: '科研天才', rarity: 'SSR', desc: '高考/硕博科研与AI硬科技创业强力加成', effects: { intellect: 12, studyMult: 1.3 } },
    { id: 'frugal_master', name: '理财小能手', rarity: 'N', desc: '日常开销降低12%，存款利率小幅提高', effects: { eq: 2, livingSave: 0.88 } },
    { id: 'night_owl', name: '熬夜战神', rarity: 'N', desc: '夜间效率极高，智力+5 但初始健康-4', effects: { intellect: 5, health: -4 } },
    { id: 'family_warmth', name: '旺家福星', rarity: 'SR', desc: '家庭氛围和睦，伴侣支持与子女成长双加成', effects: { mood: 6, familyBonus: 1 } },
    { id: 'hupu_sense', name: '步行街老哥', rarity: 'R', desc: '阅贴无数防骗意识满级，相亲/理财不易踩坑', effects: { eq: 5, mood: 5 } },
    { id: 'sports_star', name: '篮球场战神', rarity: 'N', desc: '体能与青春魅力拉满，校园人气超高', effects: { health: 7, charm: 6 } },
    { id: 'golden_tongue', name: '谈判鬼才', rarity: 'SR', desc: '谈薪跳槽、融资路演与商业合作无往不利', effects: { eq: 10, intellect: 3 } },
    { id: 'old_money_luck', name: '长寿基因', rarity: 'SR', desc: '家族长寿体质，60岁后抗衰老效果显著', effects: { health: 8, mood: 4 } }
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
    { id: 'perfect_life', name: '步行街满分', icon: '💯', desc: '人生终局获得9.5分以上极高评价' }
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
    const origin = FAMILY_ORIGINS.find(o => o.key === cfg.originKey) || weightedPick(FAMILY_ORIGINS);
    const fatherJob = pick(origin.fatherJobs);
    const motherJob = pick(origin.motherJobs);
    const familyAnnualIncome = roundInt(rand(origin.annualIncome[0], origin.annualIncome[1]) * (0.85 + city.salaryMult * 0.2));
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
      baseStats = { ...cfg.customStats };
    } else {
      baseStats = {
        health: clamp(randInt(58, 82) + origin.statBonus.health, 32, 96),
        intellect: clamp(randInt(44, 72) + origin.statBonus.intellect, 28, 96),
        eq: clamp(randInt(42, 70) + origin.statBonus.eq, 28, 96),
        charm: clamp(randInt(40, 72) + origin.statBonus.charm, 28, 96),
        mood: clamp(randInt(60, 82) + origin.statBonus.mood, 38, 96)
      };
      for (const t of talents) {
        if (t.effects.health) baseStats.health = clamp(baseStats.health + t.effects.health, 25, 100);
        if (t.effects.intellect) baseStats.intellect = clamp(baseStats.intellect + t.effects.intellect, 25, 100);
        if (t.effects.eq) baseStats.eq = clamp(baseStats.eq + t.effects.eq, 25, 100);
        if (t.effects.charm) baseStats.charm = clamp(baseStats.charm + t.effects.charm, 25, 100);
        if (t.effects.mood) baseStats.mood = clamp(baseStats.mood + t.effects.mood, 25, 100);
      }
    }

    return {
      name, gender, birthYear: cfg.birthYear || randInt(1996, 2004),
      city, origin, fatherJob, motherJob, familyAnnualIncome, familyAssets,
      talents, stats: baseStats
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

    const s = {
      version: APP_VERSION,
      phase: 'playing',
      tab: 'main',
      financeSubTab: 'bank',
      shopSubTab: 'house',
      age: 0,
      quarter: 1,
      birthYear: draft.birthYear,
      economy: 'normal',
      economyQuartersLeft: randInt(6, 12),
      macroNews: ECONOMY_CYCLES.normal.news,

      name: draft.name,
      gender: draft.gender,
      city: draft.city,
      origin: {
        ...draft.origin,
        fatherJob: draft.fatherJob,
        motherJob: draft.motherJob,
        annualIncome: draft.familyAnnualIncome,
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
        relation: clamp(72 + Math.round((draft.origin.supportLevel - 50) * 0.3), 55, 95),
        health: randInt(78, 92),
        inherited: false
      },

      stage: 'infant',
      education: {
        level: '未入学',
        schoolTier: 'none',
        schoolName: '家中成长',
        major: null,
        majorId: null,
        studyEffort: 50,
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
        cash: draft.origin.key === 'tycoon' ? 8888 : (draft.origin.key === 'merchant' ? 2888 : 888),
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
    s.flags.yearAccum = { income: 0, expense: 0, startNW: s.flags.peakNetWorth };
    addLog(s, '出生', `降生于${s.city.name}·${s.origin.label}`,
      `公元${s.birthYear}年春，你在${s.city.name}的一声啼哭中来到人间。父亲是${s.origin.fatherJob}，母亲是${s.origin.motherJob}，家庭年入约${fmtMoney(s.origin.annualIncome)}。天生拥有「${s.talents.map(t => t.name).join('」「')}」，收下第一份压岁钱 ${fmtMoney(s.finance.cash)}！`);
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
    '融资捷报', '敲钟上市', '并购退出', '天降横财', '突发意外', '意外事故',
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
    if (s.career.hasJob && s.career.trackId && s.career.trackId !== 'freelance') {
      const tr = CAREER_TRACKS[s.career.trackId];
      if (tr && s.career.level >= tr.levels.length - 1) unlockAch(s, 'top_exec');
    }
  }

  function applyStatDelta(s, changes) {
    const parts = [];
    const labels = { health: '健康', intellect: '智力', eq: '情商', charm: '魅力', mood: '心态' };
    for (const [k, v] of Object.entries(changes || {})) {
      if (!v) continue;
      let delta = v;
      if (k === 'intellect' && delta > 0) {
        const mult = s.talents.reduce((m, t) => m * (t.effects.studyMult || 1), 1);
        delta = Math.round(delta * mult);
      }
      if (k === 'mood' && delta < 0 && hasTalent(s, 'zen_mind')) delta = Math.round(delta * 0.7);
      if (k === 'health' && delta < 0 && hasTalent(s, 'iron_body')) delta = Math.round(delta * 0.72);
      s.stats[k] = clamp(roundInt(s.stats[k] + delta), 0, 100);
      parts.push(`${labels[k]}${delta > 0 ? '+' : ''}${delta}`);
    }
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

  function ensureV22State(s) {
    if (!s || !s.finance) return s;
    s.version = APP_VERSION;
    if (!s.flags) s.flags = {};
    if (!Array.isArray(s.flags.recentChoiceIds)) s.flags.recentChoiceIds = [];
    if (!Array.isArray(s.flags.recentEventIds)) s.flags.recentEventIds = [];

    // 同步 10 只基金（保留旧档持仓与历史）
    const fundMap = new Map((s.finance.funds || []).map(f => [f.id, f]));
    s.finance.funds = FUND_CATALOG.map(tpl => {
      const old = fundMap.get(tpl.id);
      if (old) return { ...tpl, ...old, cat: tpl.cat, risk: tpl.risk, desc: tpl.desc, antiCycle: tpl.antiCycle || false };
      return {
        ...tpl, shares: 0, avgCost: tpl.nav,
        history: [+(tpl.nav * 0.96).toFixed(3), +(tpl.nav * 0.98).toFixed(3), +(tpl.nav * 0.99).toFixed(3), tpl.nav],
        lastChange: 0
      };
    });

    // 同步 16 只股票（保留旧档持仓与历史）
    const stockMap = new Map((s.finance.stocks || []).map(x => [x.id, x]));
    s.finance.stocks = STOCK_CATALOG.map(tpl => {
      const old = stockMap.get(tpl.id);
      if (old) return { ...tpl, ...old, cat: tpl.cat, pe: tpl.pe, sector: tpl.sector, desc: tpl.desc, antiCycle: tpl.antiCycle || false };
      return {
        ...tpl, shares: 0, avgCost: tpl.price,
        history: [+(tpl.price * 0.94).toFixed(2), +(tpl.price * 0.97).toFixed(2), +(tpl.price * 0.99).toFixed(2), tpl.price],
        lastChange: 0
      };
    });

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

    if (!s.stockFilter) s.stockFilter = 'all';
    if (!s.fundFilter) s.fundFilter = 'all';
    if (!s.entityFilter) s.entityFilter = 'all';
    if (!s.startupFilter) s.startupFilter = 'all';
    return s;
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
        proMiss: item.status === 'verified_pro' && item.guessedTruth !== item.isTrue,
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
    const mktRes = stepMarketSession(s, false);
    const investDelta = mktRes.investDelta;
    const divTotal = mktRes.divTotal;
    if (divTotal > 0) {
      income += divTotal;
      detail.push(`股息分红 +${fmtMoneyShort(divTotal)}`);
    }

    // 5) 实体产业（支持经营策略：薄利走量 / 稳健口碑 / 高端提价）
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
    if (ventureNet !== 0) {
      if (ventureNet > 0) income += ventureNet; else expense += Math.abs(ventureNet);
      detail.push(`创业 ${ventureNet >= 0 ? '+' : ''}${fmtMoneyShort(ventureNet)}`);
    }

    // 7) 房车估值、租金与保养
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
    if (s.age >= 18) {
      const hasPrimaryHouse = s.assets.houses.some(h => !h.isRented);
      const baseLiving = (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd')
        ? 3600 : (hasPrimaryHouse ? 5500 : 10800);
      let mult = s.city.livingMult;
      if (hasTalent(s, 'frugal_master')) mult *= 0.88;
      if (s.romance.status === 'married' && s.romance.partner) {
        mult *= s.romance.partner.personalityKey === 'frugal' ? 1.15 : 1.32;
      }
      const living = roundInt(baseLiving * mult);
      expense += living;
      detail.push(`生活${hasPrimaryHouse ? '' : '房租'} -${fmtMoneyShort(living)}`);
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
    s.finance.lastQuarterCashflow = { income, expense, investDelta: roundInt(investDelta), detail };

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
  }

  function advanceAnnualAging(s) {
    s.age += 1;

    // 父母衰老与继承
    if (s.parents.fatherAlive) s.parents.fatherAge += 1;
    if (s.parents.motherAlive) s.parents.motherAge += 1;
    if ((s.parents.fatherAlive || s.parents.motherAlive) && Math.max(s.parents.fatherAge, s.parents.motherAge) >= 68) {
      s.parents.health = clamp(s.parents.health - randInt(2, 6), 0, 100);
      if (s.parents.fatherAlive && (s.parents.fatherAge >= 92 || (s.parents.fatherAge >= 74 && Math.random() < (s.parents.fatherAge - 70) * 0.015))) {
        s.parents.fatherAlive = false;
        s.stats.mood = clamp(s.stats.mood - 12, 0, 100);
        addLog(s, '亲情', `父亲因病离世（享年${s.parents.fatherAge}岁）`, '子欲养而亲不待，你强忍悲痛操办了父亲后事。');
      }
      if (s.parents.motherAlive && (s.parents.motherAge >= 94 || (s.parents.motherAge >= 75 && Math.random() < (s.parents.motherAge - 71) * 0.014))) {
        s.parents.motherAlive = false;
        s.stats.mood = clamp(s.stats.mood - 12, 0, 100);
        addLog(s, '亲情', `母亲安详辞世（享年${s.parents.motherAge}岁）`, '母亲永远离开了你，留给你一生最温暖的记忆。');
      }
      if (!s.parents.fatherAlive && !s.parents.motherAlive && !s.parents.inherited) {
        s.parents.inherited = true;
        const inherit = roundInt(s.origin.familyAssets * rand(0.45, 0.85));
        s.finance.cash += inherit;
        addLog(s, '继承', `继承父母遗产 ${fmtMoney(inherit)}`, '父母省吃俭用留下的房产与积蓄全部交到了你手上。');
      }
    }

    if (s.romance.partner) s.romance.partner.age += 1;

    if (s.career.hasJob && !s.career.isRetired) {
      s.career.yearsWorked += 1;
      if (s.career.performance >= 68 && Math.random() < 0.45) {
        s.career.quarterlySalary = roundInt(s.career.quarterlySalary * rand(1.03, 1.08));
      }
    }

    // 子女成长与升学成家
    const schoolBonus = getSchoolHouseBonus(s);
    const partnerEduBoost = (s.romance.partner && s.romance.partner.support >= 72) ? 1 : 0;
    for (const c of s.children) {
      c.age += 1;
      const eduGain = (c.eduStyle === 'elite' ? randInt(4, 7) : (c.eduStyle === 'cram' ? randInt(2, 5) : randInt(1, 3))) + partnerEduBoost;
      const moodShift = c.eduStyle === 'elite' ? -1 : (c.eduStyle === 'normal' ? 2 : 0);
      if (c.age <= 18) {
        c.intellect = clamp(c.intellect + eduGain + (schoolBonus >= 15 ? 2 : 0), 20, 100);
        c.happiness = clamp(c.happiness + moodShift, 20, 100);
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
        c.annualIncome = roundInt(rand(90000, 160000) * rankMult * s.city.salaryMult * 0.85);
        addLog(s, '子女就业', `${c.name}大学毕业：入职${c.careerTitle}`, `起薪年入约 ${fmtMoney(c.annualIncome)}。`);
      }
      if (c.age > 22 && c.age < 50 && c.annualIncome > 0) c.annualIncome = roundInt(c.annualIncome * rand(1.02, 1.07));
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
      const support = clamp(randInt(48, 86) + per.supportBonus + fam.supportMod + (hasTalent(s, 'family_warmth') ? 6 : 0), 25, 99);
      const channelLabels = {
        mixed: s.age <= 24 ? pick(['大学校园邂逅', '朋友聚会认识', '亲戚牵线介绍', '兴趣社团结识']) : pick(['同事/客户结识', '亲戚介绍相亲', '朋友攒局认识', '相亲角匹配']),
        matchmaker: '资深红娘严选相亲',
        elite: '高端精英圈层酒会'
      };
      list.push({
        id: uid(), name: randomFullName(targetGender), gender: targetGender, age: candAge,
        job: pick(jobsByTier[fam.key]), beauty,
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
    return {
      id: uid(), name: s.name[0] + pick(g === '男' ? MALE_NAMES : FEMALE_NAMES), gender: g, age: 0,
      health: randInt(74, 96), intellect: baseInt,
      talent: pick(['数理敏感', '艺术灵气', '表达达人', '运动健将', '情绪稳定', '好奇宝宝', '动手奇才']),
      happiness: randInt(75, 95), bond: clamp(78 + (hasTalent(s, 'family_warmth') ? 8 : 0), 60, 98),
      eduLevel: isTwin ? '双胞胎新生儿' : '新生儿', eduStyle: 'normal',
      careerTitle: '', annualIncome: 0, married: false, hasGrandchild: false, quarterlyCost: 0, helpedHouse: false
    };
  }

  // =========================================================================
  // 7. 季度决策与虎扑风随机事件引擎
  // =========================================================================
  function buildQuarterEvent(s) {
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
      const canKey = s.stats.intellect >= 62 || ['scholar', 'tycoon'].includes(s.origin.key);
      return {
        isMilestone: true, badge: '人生节点 · 小升初', title: '12岁迈入初中，青春期序幕拉开',
        desc: `告别小学生身份！凭借当前智力(${s.stats.intellect})与平时积累，你迎来了初中择校。`,
        choices: [
          {
            title: canKey ? '考入市重点实验中学' : '冲刺民办名校实验班', tag: canKey ? '学霸录取' : '需要实力',
            desc: '超高重高率、全员冲刺，三年后直指省重点高中！', preview: '智力+7 · 心态-3 · 中考优势↑',
            disabled: !canKey && s.stats.intellect < 55, disabledTip: '智力需≥55',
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
      const tier = examScore >= 68 ? 'key_high' : (examScore >= 50 ? 'normal_high' : 'vocational');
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
        const baseScore = 300 + s.stats.intellect * 3.75 + (s.education.schoolTier === 'key' ? 42 : 12) + s.city.eduBonus * 1.4 + (s.education.studyEffort - 50) * 0.45 + (s.flags.repeatedGaokao ? 32 : 0) + randInt(-24, 28);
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

    // 记录本季抽出的卡ID，确保接下来 2~3 季优先抽完全不同的行动卡
    const memLimit = Math.max(4, Math.min(9, eligible.length - targetCount));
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

  function buildRegularQuarterChoices(s) {
    const season = SEASON_TAG[s.quarter];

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
      const schoolDesc = `${s.education.schoolName} · ${pick(isMid ? ['数理化难度攀升，中考目标愈发清晰。', '球场、社团、学业与零花钱理财，少年生活丰富多彩。', '12岁起已解锁「基金股票」监护账户，课余也能练练手！'] : ['期末三好学生评选临近，校园活动热火朝天。', '课余兴趣班、体育社团与小本生意都充满新鲜感。', '每一季都有不同际遇，均衡成长还是单点冲刺由你决定！'])}`;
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

    return pick(pool);
  }

  // =========================================================================
  // 8. 核心推进控制（含全阶段随机意外/事故/奇遇引擎）
  // =========================================================================
  function rollQuarterIncident(s) {
    // 约 30% 概率触发当季随机意外（有好有坏，随年龄与资产动态触发）
    if (Math.random() > 0.30) return null;
    const pool = [];

    if (s.age <= 5) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '长辈寿宴发大红包', text: '你在酒席上乖巧拜年逗乐全场，长辈们笑呵呵塞来厚红包！', apply: (st) => { const g = roundInt(rand(1200, 4500)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 5, 0, 100); return `+${fmtMoneyShort(g)} · 心态+5`; } },
        { good: true, tag: '意外奇遇', title: '拍童装宣传照获酬劳', text: '在公园玩耍被摄影师看中，客串了本地童装海报小模特！', apply: (st) => { const g = roundInt(rand(1800, 4800)); st.finance.cash += g; st.stats.charm = clamp(st.stats.charm + 4, 0, 100); return `+${fmtMoneyShort(g)} · 魅力+4`; } },
        { good: false, tag: '意外事故', title: '半夜突发高烧进急诊', text: '换季病毒来袭烧到39.5℃，爸妈连夜抱你去医院挂水才退烧。', apply: (st) => { st.stats.health = clamp(st.stats.health - 5, 18, 100); st.stats.mood = clamp(st.stats.mood - 3, 12, 100); return '健康-5 · 心态-3'; } },
        { good: false, tag: '突发意外', title: '滑梯淘气摔破膝盖', text: '小区玩滑梯太猛蹭破一大块皮，涂碘伏哭得撕心裂肺。', apply: (st) => { st.stats.health = clamp(st.stats.health - 3, 18, 100); st.stats.mood = clamp(st.stats.mood - 4, 12, 100); return '健康-3 · 心态-4'; } }
      );
    } else if (s.age <= 14) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '作文/奥赛斩获市级奖', text: '随手投稿的作品竟然拿了市级大奖，学校颁发荣誉证书和奖金！', apply: (st) => { st.finance.cash += 2000; st.stats.intellect = clamp(st.stats.intellect + 4, 0, 100); st.stats.mood = clamp(st.stats.mood + 6, 0, 100); return '+¥2,000 · 智力+4'; } },
        { good: true, tag: '意外奇遇', title: '帮邻居寻回爱犬获重谢', text: '放学路上帮隔壁阿姨找回走丢的柯基，阿姨硬塞给你一笔谢礼！', apply: (st) => { st.finance.cash += 1500; st.stats.eq = clamp(st.stats.eq + 3, 0, 100); return '+¥1,500 · 情商+3'; } },
        { good: false, tag: '意外事故', title: '骑自行车摔车轻度骨折', text: '下坡刹车不及连人带车翻进草丛，打石膏在家休养了大半个月。', apply: (st) => { st.stats.health = clamp(st.stats.health - 6, 18, 100); st.stats.mood = clamp(st.stats.mood - 4, 12, 100); return '健康-6 · 心态-4'; } },
        { good: false, tag: '突发意外', title: '近视加深配镜+考试失常', text: '黑板越看越模糊导致月考看错两道大题，回家挨了一顿批。', apply: (st) => { st.stats.mood = clamp(st.stats.mood - 5, 12, 100); st.stats.health = clamp(st.stats.health - 2, 18, 100); return '心态-5 · 健康-2'; } }
      );
    } else if (s.age <= 17) {
      pool.push(
        { good: true, tag: '意外奇遇', title: '模考黑马逆袭上红榜', text: '突然打通数理任督二脉，一次模考猛进八十名惊呆班主任！', apply: (st) => { st.stats.intellect = clamp(st.stats.intellect + 4, 0, 100); st.stats.mood = clamp(st.stats.mood + 7, 0, 100); return '智力+4 · 心态+7'; } },
        { good: true, tag: '意外奇遇', title: '收到暗恋对象的加油纸条', text: '课桌抽屉里多了一瓶热牛奶和一张工整小纸条，整季动力爆棚！', apply: (st) => { st.stats.mood = clamp(st.stats.mood + 9, 0, 100); st.stats.charm = clamp(st.stats.charm + 3, 0, 100); return '心态+9 · 魅力+3'; } },
        { good: false, tag: '意外事故', title: '熬夜刷题突发急性胃炎', text: '空腹喝冰咖啡硬扛到凌晨两点，胃痛难忍被送到医院挂急诊。', apply: (st) => { st.stats.health = clamp(st.stats.health - 6, 18, 100); st.stats.mood = clamp(st.stats.mood - 4, 12, 100); return '健康-6 · 心态-4'; } },
        { good: false, tag: '突发意外', title: '体育课崴脚韧带拉伤', text: '抢篮板落地踩到别人脚面，拄着拐杖单脚跳去教室上了一周课。', apply: (st) => { st.stats.health = clamp(st.stats.health - 5, 18, 100); return '健康-5'; } }
      );
    } else if (s.stage === 'university' || s.stage === 'grad' || s.stage === 'phd') {
      pool.push(
        { good: true, tag: '意外奇遇', title: '顺手抽盲盒/彩票中大奖', text: '校门口随手买张刮刮乐竟然刮出头奖，室友们起哄让你请吃火锅！', apply: (st) => { const g = roundInt(rand(8000, 28000)); st.finance.cash += g; st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return `+${fmtMoneyShort(g)} · 心态+8`; } },
        { good: true, tag: '意外奇遇', title: '校招偶遇校友大佬内推', text: '学术讲座上一番精彩提问引起校友高管注意，加了微信承诺帮你内推！', apply: (st) => { st.stats.eq = clamp(st.stats.eq + 5, 0, 100); st.stats.mood = clamp(st.stats.mood + 5, 0, 100); return '情商+5 · 心态+5'; } },
        { good: false, tag: '意外事故', title: '笔记本进水主板报废', text: '熬夜写报告手滑打翻奶茶，紧急修电脑+抢救资料花了一大笔！', apply: (st) => { const loss = Math.min(st.finance.cash, 6500); st.finance.cash -= loss; st.stats.mood = clamp(st.stats.mood - 6, 0, 100); return `-${fmtMoneyShort(loss)} · 心态-6`; } },
        { good: false, tag: '突发意外', title: '夜市外卖吃坏突发肠胃炎', text: '半夜上吐下泻室友连夜打车送你挂急诊，再也不敢乱吃路边摊了。', apply: (st) => { st.finance.cash -= 1200; st.stats.health = clamp(st.stats.health - 6, 15, 100); return '-¥1,200 · 健康-6'; } }
      );
    } else if (!s.career.isRetired) {
      // 成年人专属：与房、车、伴侣、工作、创业、健康紧密挂钩的好坏意外！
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
      pool.push(
        { good: true, tag: '意外奇遇', title: '见义勇为救人获政府嘉奖', text: '路遇老人落水/险情你果断伸出援手，获评先进个人并奖励现金，朋友圈刷屏点赞！', apply: (st) => { st.finance.cash += 20000; st.stats.charm = clamp(st.stats.charm + 5, 0, 100); st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return '+¥2万 · 魅力+5'; } },
        { good: false, tag: '意外事故', title: '加班疲劳突发急性阑尾炎住院', text: '凌晨腹痛难忍打120做了微创手术，躺病床上才惊觉健康比加班费贵重一万倍。', apply: (st) => { const cost = roundInt(rand(9000, 22000)); st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - 9, 0, 100); st.stats.mood = clamp(st.stats.mood - 5, 0, 100); return `医疗-${fmtMoneyShort(cost)} · 健康-9`; } }
      );
    } else {
      // 退休养老阶段（60-100岁）好坏意外
      pool.push(
        { good: true, tag: '意外奇遇', title: '养老金普调+老单位补发补贴', text: '政策暖心上调养老金基数，每季养老金永久上涨8%，顺带补发一笔慰问金！', apply: (st) => { st.career.quarterlyPension = roundInt(st.career.quarterlyPension * 1.08); st.finance.cash += 12000; st.stats.mood = clamp(st.stats.mood + 7, 0, 100); return '养老金+8% · +¥1.2万'; } },
        { good: true, tag: '意外奇遇', title: '老社区加装电梯+书法展夺冠', text: '出门上下楼轻松多了，你的字画还在全市老年展拿了一等奖！', apply: (st) => { if (st.assets.houses.length) st.assets.houses[0].currentValue = roundInt(st.assets.houses[0].currentValue * 1.08); st.stats.mood = clamp(st.stats.mood + 8, 0, 100); return '心态+8 · 房产增值'; } },
        { good: false, tag: '意外事故', title: '雨天买菜路滑摔倒骨裂住院', text: '幸好路人及时帮忙拨打120，住院调养了整整一季，老来出行千万慢走！', apply: (st) => { const cost = hasItem(st, 'elder_vip') ? 5000 : 24000; st.finance.cash -= cost; st.stats.health = clamp(st.stats.health - (hasItem(st, 'elder_vip') ? 5 : 10), 0, 100); return `住院-${fmtMoneyShort(cost)} · 健康-${hasItem(st, 'elder_vip') ? 5 : 10}`; } },
        { good: false, tag: '突发意外', title: '季节交替血压骤升急诊观察', text: '医生严厉叮嘱少盐少油按时吃药，子女吓得赶紧给你买了一堆监测仪。', apply: (st) => { st.finance.cash -= 6500; st.stats.health = clamp(st.stats.health - 6, 0, 100); return '医疗-¥6,500 · 健康-6'; } }
      );
    }

    const picked = pick(pool);
    const impact = picked.apply(s);
    addLog(s, picked.tag, picked.title, picked.text, impact);
    return { good: picked.good, title: picked.title, text: picked.text, impact };
  }

  function executeChoice(choiceIdx, silent = false) {
    if (!state || state.phase !== 'playing') return;
    const ev = state.currentEvent;
    if (!ev || !ev.choices[choiceIdx]) return;
    const ch = ev.choices[choiceIdx];
    if (ch.disabled) return;

    const prevAge = state.age, prevQ = state.quarter, prevNW = calcNetWorth(state);
    const res = ch.run(state) || { text: '充实平淡的一季过去了。', deltas: '' };
    const logTag = ev.isMilestone ? '里程碑' : (res.tag || ev.logTag || `Q${prevQ}${SEASON_TAG[prevQ]}`);
    addLog(state, logTag, ch.title, res.text, res.deltas);

    settleQuarterFinancesAndLife(state);
    const incident = ev.isMilestone ? null : rollQuarterIncident(state);
    advanceEconomy(state);
    checkAchievements(state);

    const nwAfter = calcNetWorth(state);
    const cf = state.finance.lastQuarterCashflow || { income: 0, expense: 0, investDelta: 0, detail: [] };
    if (!state.flags.yearAccum) state.flags.yearAccum = { income: 0, expense: 0, startNW: prevNW };
    state.flags.yearAccum.income += cf.income || 0;
    state.flags.yearAccum.expense += cf.expense || 0;

    state.flags.lastQuarterFeedback = {
      age: prevAge, quarter: prevQ, choiceTitle: ch.title, resultText: res.text, deltas: res.deltas, nwDiff: nwAfter - prevNW, cashflow: cf, incident
    };

    if (state.stats.health <= 0) {
      finishLife(state, state.age < 55 ? '因长期劳累与健康透支，遗憾早逝' : '油尽灯枯，在亲友陪伴下走完人生旅程');
      return;
    }

    if (state.quarter < 4) {
      state.quarter += 1;
    } else {
      if (state.age >= 100) {
        unlockAch(state, 'centenarian');
        finishLife(state, '寿登期颐，百岁圆满！走完了波澜壮阔的世纪人生');
        return;
      }
      state.flags.lastYearReport = {
        age: prevAge, year: state.birthYear + prevAge,
        income: state.flags.yearAccum.income, expense: state.flags.yearAccum.expense,
        nwDiff: nwAfter - state.flags.yearAccum.startNW, netWorth: nwAfter
      };
      state.quarter = 1;
      advanceAnnualAging(state);
      state.flags.yearAccum = { income: 0, expense: 0, startNW: calcNetWorth(state) };
      checkAchievements(state);
      if (state.stats.health <= 0) {
        finishLife(state, '岁月静逝，安详辞世');
        return;
      }
    }

    state.currentEvent = buildQuarterEvent(state);
    autoSave(state);
    if (!silent) render();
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
    checkAchievements(state); autoSave(state); render();
  }
  function verifyIntel(intelId, mode = 'free') {
    ensureV22State(state);
    const item = state.finance.marketIntel.find(x => x.id === intelId);
    if (!item) return;
    if (mode === 'pro') {
      if (item.status === 'verified_pro') return showToast('已购买该条消息的机构尽调研报', 'primary');
      const fee = getProVerifyFee(state);
      if (state.finance.cash < fee) return showToast(`付费机构尽调需 ${fmtMoney(fee)}（现金不足）`, 'error');
      state.finance.cash -= fee;
      item.status = 'verified_pro';
      // 现实中机构尽调也不是100%准！准确率约 76%~88%，仍有 12%~24% 看走眼/反指翻车风险
      const acc = clamp(
        0.76 + state.stats.eq * 0.0008 + (hasItem(state, 'mba') ? 0.04 : 0) + (hasTalent(state, 'stock_sense') ? 0.04 : 0),
        0.76, 0.88
      );
      const accurate = Math.random() < acc;
      const guessed = accurate ? item.isTrue : !item.isTrue;
      const confPct = roundInt(acc * 100);
      item.guessedTruth = guessed;
      item.confidence = confPct;
      if (guessed) {
        item.verifyNote = item.dir === 'bull'
          ? `📋 机构研报（花费${fmtMoneyShort(fee)} · 置信约${confPct}%）：产业链交叉调研倾向认为利好较可信，但须防「利好见光死」或机构误判！`
          : `📋 机构研报（花费${fmtMoneyShort(fee)} · 置信约${confPct}%）：多方访谈显示利空压力大概率存在，但也不排除「利空出尽」反弹。`;
      } else {
        item.verifyNote = item.dir === 'bull'
          ? `📋 机构研报（花费${fmtMoneyShort(fee)} · 置信约${confPct}%）：核查发现多处数据存疑，疑似小作文诱多；但短线情绪失控时仍可能冲高。`
          : `📋 机构研报（花费${fmtMoneyShort(fee)} · 置信约${confPct}%）：未发现实质经营恶化，疑似假利空洗盘；但恐慌踩踏期切忌盲目梭哈接飞刀。`;
      }
      showToast(`📋 已支付 ${fmtMoney(fee)} 获取机构研报（仅供参考，仍存误判与市场博弈风险）`, 'primary');
    } else {
      if (item.status !== 'unverified') return showToast('已完成自行研判，可花钱请买方机构深度尽调（也非100%准）', 'primary');
      const acc = clamp(0.52 + (state.stats.intellect + state.stats.eq) * 0.0012 + (hasTalent(state, 'stock_sense') ? 0.07 : 0), 0.52, 0.76);
      const accurate = Math.random() < acc;
      const guessed = accurate ? item.isTrue : !item.isTrue;
      const confPct = roundInt(acc * 100);
      item.status = 'checked_free';
      item.guessedTruth = guessed;
      item.confidence = confPct;
      item.verifyNote = guessed
        ? `🧠 自行研判（把握约${confPct}%）：翻看财报与筹码感觉多半靠谱，但单凭个人经验看走眼很常见。`
        : `🧠 自行研判（把握约${confPct}%）：越看越像主力写小作文画大饼，但万一是真利好/真雷也可能踏空。`;
      showToast(`🧠 自行研判完成（估约 ${confPct}% 把握，股市有风险）`, 'primary');
    }
    autoSave(state); render();
  }

  function pulseMarketDay() {
    if (!state || state.phase !== 'playing') return;
    ensureV22State(state);
    if (state.finance.dailyPulseUsed >= 5) {
      return showToast('本季度 5 个波段交易日已用完，请回「本季」推进下季度刷新！', 'warning');
    }
    state.finance.dailyPulseUsed += 1;
    const res = stepMarketSession(state, true);
    checkAchievements(state);
    autoSave(state);
    const dirTxt = res.idxRet >= 0 ? `涨 +${(res.idxRet * 100).toFixed(2)}%` : `跌 ${(res.idxRet * 100).toFixed(2)}%`;
    showToast(`📅 第 ${state.finance.marketDay} 交易日开盘！大盘${dirTxt}，${res.settledCount}条昨日情报已兑现，新快讯已送达！`, res.idxRet >= 0 ? 'success' : 'warning');
    render();
  }

  function tradeStock(stockId, action, pct) {
    if (state.age < 12) return showToast('需满12岁才可开启监护人/个人证券账户', 'warning');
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
  function launchStartup(templateId) {
    const tpl = STARTUP_CATALOG.find(v => v.id === templateId);
    if (!tpl) return;
    const minAge = tpl.minAge || 18;
    if (state.age < minAge) return showToast(`该赛道需满${minAge}岁方可启动创业`, 'warning');
    if (state.finance.ventures.length >= 5) return showToast('最多同时掌舵5家创业公司', 'warning');
    if (state.stats.intellect < tpl.minInt || state.stats.eq < tpl.minEq) return showToast(`需智力≥${tpl.minInt}且情商≥${tpl.minEq}`, 'error');
    if (state.finance.cash < tpl.cost) return showToast(`启动资金不足（需 ${fmtMoney(tpl.cost)}）`, 'error');
    state.finance.cash -= tpl.cost;
    const coName = `${pick(['星火', '麒麟', '极光', '远景', '青云', '盛世', '深蓝', '未来', '凌霄', '辰星'])}${tpl.name.slice(0, 4)}`;
    state.finance.ventures.push({ id: uid(), templateId: tpl.id, cat: tpl.cat, name: coName, industry: tpl.industry, initCost: tpl.cost, valuation: roundInt(tpl.cost * 1.3), growthCap: tpl.growthCap, equity: 100, stage: 0, quarterlyProfit: tpl.baseProfit, lastProfit: 0, quartersActive: 0, fundedRound: 0, marketingBoost: 0, isIPO: false });
    addLog(state, '创业启航', `创办「${coName}」（${tpl.industry}）`, `投入 ${fmtMoney(tpl.cost)}，100%持股启航！`);
    showToast(`🚀 「${coName}」挂牌成立！`, 'success'); autoSave(state); render();
  }
  function ventureAction(vId, act) {
    const idx = state.finance.ventures.findIndex(v => v.id === vId);
    if (idx < 0) return;
    const v = state.finance.ventures[idx];
    if (act === 'invest') {
      const cost = roundInt(Math.max(20000, v.valuation * 0.16));
      if (state.finance.cash < cost) return showToast(`增资需 ${fmtMoney(cost)}`, 'error');
      state.finance.cash -= cost; v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(1.25, 1.48)));
      v.quarterlyProfit = v.quarterlyProfit > 0 ? roundInt(v.quarterlyProfit * 1.35) : roundInt(Math.abs(v.quarterlyProfit) * 1.2);
      showToast(`增资成功！估值升至 ${fmtMoney(v.valuation)}`, 'success');
    } else if (act === 'marketing') {
      const cost = roundInt(Math.max(8000, Math.min(350000, v.valuation * 0.08)));
      if (state.finance.cash < cost) return showToast(`营销破圈需 ${fmtMoney(cost)}`, 'error');
      state.finance.cash -= cost;
      v.marketingBoost = clamp((v.marketingBoost || 0) + 1.5, 0, 4);
      v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(1.08, 1.18)));
      showToast(`📣 营销投流爆火！近期营收与融资成功率大幅提升`, 'success');
    } else if (act === 'fundraise') {
      if (v.fundedRound >= 3) return showToast('已完成C轮，直接冲刺IPO吧！', 'warning');
      const prob = 0.45 + (state.stats.eq + state.stats.intellect) / 380 + (hasItem(state, 'mba') ? 0.15 : 0) + (hasTalent(state, 'golden_tongue') ? 0.1 : 0) + Math.min(0.18, (v.marketingBoost || 0) * 0.06);
      if (Math.random() < prob) {
        v.fundedRound += 1; v.equity = Math.max(15, roundInt(v.equity * 0.82));
        v.valuation = Math.min(v.growthCap, roundInt(v.valuation * rand(2.1, 3.4)));
        v.stage = Math.min(3, v.stage + 1);
        const cashIn = roundInt(v.valuation * 0.12); state.finance.cash += cashIn;
        addLog(state, '融资捷报', `「${v.name}」融资成功！`, `估值跃升 ${fmtMoney(v.valuation)}，持股 ${v.equity}%，释放流动性 ${fmtMoney(cashIn)}。`);
        showToast(`🎉 融资成功！估值 ${fmtMoney(v.valuation)}`, 'success');
      } else {
        showToast('投资人觉得增长还不够性感，可先「营销破圈」或经营几季再来路演！', 'warning');
      }
    } else if (act === 'ipo') {
      if (v.valuation < 12000000 || v.stage < 2) return showToast('需进入扩张期且估值≥1,200万', 'warning');
      v.isIPO = true; v.stage = 4; v.valuation = Math.min(v.growthCap * 1.5, roundInt(v.valuation * rand(1.8, 2.8)));
      const cashOut = roundInt(v.valuation * (v.equity / 100) * 0.35);
      state.finance.cash += cashOut; v.equity = roundInt(v.equity * 0.65);
      unlockAch(state, 'ipo_king');
      addLog(state, '敲钟上市', `🔔「${v.name}」成功IPO上市！`, `市值 ${fmtMoney(v.valuation)}，减持套现 ${fmtMoney(cashOut)}！`);
      showToast(`🔔 IPO上市！套现 ${fmtMoney(cashOut)}`, 'success');
    } else if (act === 'exit') {
      const cashOut = roundInt(v.valuation * (v.equity / 100) * 0.9);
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
    const h = state.assets.houses[idx]; let debtClear = 0;
    if (h.mortgageLoanId) {
      const lIdx = state.finance.loans.findIndex(l => l.id === h.mortgageLoanId);
      if (lIdx >= 0) { debtClear = state.finance.loans[lIdx].remaining; state.finance.loans.splice(lIdx, 1); }
    }
    const net = h.currentValue - debtClear; state.finance.cash += net; state.assets.houses.splice(idx, 1);
    addLog(state, '房产出售', `售出「${h.name}」`, `结清按揭后净到手 ${fmtMoney(net)}。`);
    showToast(`售房净到手 ${fmtMoney(net)}`, 'success'); autoSave(state); render();
  }
  function buyCar(templateId) {
    if (state.age < 18) return showToast('需满18岁购车', 'warning');
    const tpl = CAR_CATALOG.find(c => c.id === templateId);
    if (!tpl || state.finance.cash < tpl.price) return showToast('现金不足', 'error');
    state.finance.cash -= tpl.price;
    state.assets.cars.push({ id: uid(), templateId: tpl.id, name: tpl.name, purchasePrice: tpl.price, currentValue: roundInt(tpl.price * 0.92), quarterlyUpkeep: tpl.upkeep, charmBonus: tpl.charm, eqBonus: tpl.eq, moodBonus: tpl.mood });
    state.stats.charm = clamp(state.stats.charm + tpl.charm, 0, 100); state.stats.eq = clamp(state.stats.eq + tpl.eq, 0, 100); state.stats.mood = clamp(state.stats.mood + tpl.mood, 0, 100);
    addLog(state, '喜提爱车', `全款提车「${tpl.name}」`, `花费 ${fmtMoney(tpl.price)}，排面与出行幸福感拉满！`);
    showToast(`🚗 恭喜提车：${tpl.name}！`, 'success'); checkAchievements(state); autoSave(state); render();
  }
  function sellCar(carId) {
    const idx = state.assets.cars.findIndex(c => c.id === carId);
    if (idx < 0) return;
    const c = state.assets.cars[idx]; state.finance.cash += c.currentValue; state.assets.cars.splice(idx, 1);
    addLog(state, '车产大事', `二手出售「${c.name}」`, `回款 ${fmtMoney(c.currentValue)}。`);
    showToast(`二手卖出回款 ${fmtMoney(c.currentValue)}`, 'success'); autoSave(state); render();
  }
  function buyLifestyleItem(itemId) {
    const item = LIFESTYLE_ITEMS.find(x => x.id === itemId);
    if (!item) return;
    if (!item.repeatable && hasItem(state, itemId)) return showToast('已拥有该项目', 'warning');
    if (state.finance.cash < item.price) return showToast(`需 ${fmtMoney(item.price)}`, 'error');
    state.finance.cash -= item.price; item.apply(state);
    if (!item.repeatable) state.assets.purchasedItems.push(itemId);
    addLog(state, '品质生活', `消费「${item.name}」（${fmtMoney(item.price)}）`, item.desc);
    showToast(`✨ 完成：${item.name}`, 'success'); checkAchievements(state); autoSave(state); render();
  }
  function refreshMatchCandidates(channel) {
    const fee = channel === 'elite' ? 20000 : (channel === 'matchmaker' ? 3000 : 0);
    if (state.finance.cash < fee) return showToast(`需活动/红娘费 ${fmtMoney(fee)}`, 'error');
    if (fee > 0) state.finance.cash -= fee;
    state.romance.candidates = generateCandidates(state, channel);
    showToast('已刷新本季相亲/邂逅人选！', 'success'); autoSave(state); render();
  }
  function pursueCandidate(candId) {
    if (state.romance.partner) return showToast('请先专心经营当前感情', 'warning');
    const c = state.romance.candidates.find(x => x.id === candId);
    if (!c) return;
    const nw = calcNetWorth(state);
    let score = state.stats.charm * 0.45 + state.stats.eq * 0.45 + state.education.degreeRank * 2.2
      + (state.assets.houses.length > 0 ? 14 : 0) + (state.assets.cars.some(x => x.templateId !== 'ebike') ? 6 : 0)
      + (state.career.trackId === 'gov' ? 10 : 0) + Math.min(24, Math.log10(Math.max(10000, nw)) * 3.5);
    const req = { poor: 45, working: 58, welloff: 74, rich: 92, elite: 112 }[c.familyKey] || 65;
    if (Math.random() < clamp(0.5 + (score - req) * 0.015, 0.14, 0.94)) {
      state.romance.status = 'dating'; state.romance.partner = { ...c }; state.romance.datingQuarters = 1; state.romance.candidates = [];
      state.stats.mood = clamp(state.stats.mood + 8, 0, 100);
      addLog(state, '脱单啦', `与${c.name}（${c.job}）确立恋爱关系！`, `${c.familyLabel}，年入${fmtMoney(c.quarterlyIncome * 4)}，性格「${c.personality}」，支持度 ${c.support}。`);
      showToast(`❤️ 牵手成功！与 ${c.name} 恋爱了！`, 'success');
    } else {
      state.stats.mood = clamp(state.stats.mood - 3, 0, 100);
      state.romance.candidates = state.romance.candidates.filter(x => x.id !== candId);
      showToast('遗憾发了好人卡，提升实力或再刷一批缘分吧！', 'warning');
    }
    autoSave(state); render();
  }
  function partnerInteract(act) {
    const p = state.romance.partner;
    if (!p) return;
    if (act === 'date') {
      if (state.finance.cash < 2000) return showToast('约会需¥2,000', 'error');
      state.finance.cash -= 2000; p.affection = clamp(p.affection + randInt(7, 13), 0, 100); state.stats.mood = clamp(state.stats.mood + 5, 0, 100);
      showToast(`浪漫约会！感情值升至 ${p.affection}`, 'success');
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
      state.stats.mood = clamp(state.stats.mood + 14, 0, 100);
      addLog(state, '步入婚姻', `💍 与${p.name}领证举办婚礼！`, `己方家庭资助 ${fmtMoney(ownAid)}，对方家庭支持 ${p.familyAid >= 0 ? '+' : ''}${fmtMoney(p.familyAid)}。`);
      showToast(`🎉 新婚大喜！双方净支持 ${fmtMoney(totalGift)}`, 'success');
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
      state.stats.mood = clamp(state.stats.mood + 12, 0, 100);
    } else if (act === 'breakup') {
      const wasMarried = state.romance.status === 'married';
      if (wasMarried) {
        const split = roundInt(Math.max(0, state.finance.cash * 0.35));
        state.finance.cash -= split;
        addLog(state, '离婚', `与${p.name}协议离婚`, `分割流动财产 ${fmtMoney(split)}，各自安好。`);
      } else {
        addLog(state, '分手', `与${p.name}和平分手`, '挥别错的才能和对的相逢。');
      }
      state.romance.status = 'single'; state.romance.exCount += 1; state.romance.partner = null;
      state.stats.mood = clamp(state.stats.mood - 10, 0, 100); state.romance.candidates = generateCandidates(state, 'mixed');
      showToast(wasMarried ? '已协议离婚' : '已和平分手', 'warning');
    }
    checkAchievements(state); autoSave(state); render();
  }
  function visitParents(giveMoney) {
    if (!state.parents.fatherAlive && !state.parents.motherAlive) return;
    if (giveMoney) {
      if (state.finance.cash < 10000) return showToast('现金不足¥1万', 'error');
      state.finance.cash -= 10000; state.parents.relation = clamp(state.parents.relation + 10, 0, 100); state.parents.health = clamp(state.parents.health + 6, 0, 100); state.stats.mood = clamp(state.stats.mood + 5, 0, 100);
      showToast('孝敬父母¥1万，二老笑得合不拢嘴！', 'success');
    } else {
      state.parents.relation = clamp(state.parents.relation + 5, 0, 100); state.stats.mood = clamp(state.stats.mood + 3, 0, 100);
      showToast('回家吃了顿家常菜，心里暖洋洋。', 'success');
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
  function accompanyChild(childId) {
    const c = state.children.find(x => x.id === childId);
    if (!c) return;
    c.bond = clamp(c.bond + 6, 0, 100); c.happiness = clamp(c.happiness + 5, 0, 100);
    if (c.age <= 18) c.intellect = clamp(c.intellect + 2, 0, 100);
    state.stats.mood = clamp(state.stats.mood + 3, 0, 100);
    showToast(`陪伴 ${c.name}，亲子关系升至 ${c.bond}！`, 'success'); autoSave(state); render();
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
    if (!s.flags.yearAccum) s.flags.yearAccum = { income: 0, expense: 0, startNW: calcNetWorth(s) };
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
                <div class="text-xs font-semibold mb-2">4. 自由微调初始五维（30 ~ 95）</div>
                <div class="grid grid-auto-2 gap-2">
                  ${[['health', '健康'], ['intellect', '智力'], ['eq', '情商'], ['charm', '魅力'], ['mood', '心态']].map(([k, lbl]) => `
                    <div class="flex items-center gap-2 text-xs">
                      <span style="width:36px;">${lbl}</span>
                      <input type="range" min="30" max="95" value="${d.stats[k]}" class="range-input flex-1" oninput="window.LIFE.setCustomStat('${k}', this.value)" />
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
              <div class="grid grid-2 gap-1 text-xs">
                <div><span class="muted">父亲：</span>${d.fatherJob}</div>
                <div><span class="muted">母亲：</span>${d.motherJob}</div>
                <div class="tabular"><span class="muted">年收入：</span><strong>${fmtMoney(d.familyAnnualIncome)}</strong></div>
                <div class="tabular"><span class="muted">家庭底蕴：</span><strong>${fmtMoney(d.familyAssets)}</strong></div>
              </div>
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
    return [
      { id: 'main', label: '本季', full: '本季抉择', icon: '🧭', badge: '' },
      { id: 'finance', label: '投资', full: '投资与创业', icon: '📈', badge: (s.finance.ventures.length + s.finance.entities.length) || '' },
      { id: 'shop', label: '房车', full: '房产车产购物', icon: '🏠', badge: s.assets.houses.length || '' },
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

  function renderGameShell() {
    const s = state;
    const nw = calcNetWorth(s);
    const debt = getTotalDebt(s);
    const cyc = ECONOMY_CYCLES[s.economy];
    const yearNow = s.birthYear + s.age;
    const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
    const tabs = getNavTabs(s);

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
                  ${yearNow}年 · ${s.education.level}${s.education.major ? `(${s.education.major})` : ''} · ${s.career.hasJob || s.career.isRetired ? s.career.title : s.education.schoolName}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-1 flex-wrap">
              <span class="badge badge-muted" title="${cyc.news}">${cyc.icon} ${cyc.label}</span>
              <button onclick="window.LIFE.openSaveModal()" class="btn btn-primary btn-sm">💾 存取档</button>
              <button onclick="window.LIFE.toggleTheme()" class="btn btn-ghost btn-sm" title="切换护眼模式">${isDark ? '☀️' : '🌙'}</button>
              <button onclick="window.LIFE.confirmRestart()" class="btn btn-ghost btn-sm">重开</button>
            </div>
          </div>

          <div class="grid grid-header-stats gap-3 divider-t">
            <div class="grid grid-3 gap-2">
              <div class="subtle-box px-3 py-2">
                <div class="text-xs muted">可用现金</div>
                <div class="text-sm font-bold tabular ${s.finance.cash < 0 ? 'text-error' : ''}">${fmtMoney(s.finance.cash)}</div>
              </div>
              <div class="subtle-box px-3 py-2">
                <div class="text-xs muted">总净资产</div>
                <div class="text-sm font-bold tabular text-primary">${fmtMoney(nw)}</div>
              </div>
              <div class="subtle-box px-3 py-2">
                <div class="text-xs muted">当前负债</div>
                <div class="text-sm font-bold tabular ${debt > 0 ? 'text-warning' : 'muted'}">${fmtMoney(debt)}</div>
              </div>
            </div>

            <div class="grid grid-5 gap-1">
              ${[
                ['健康', s.stats.health, s.stats.health <= 25 ? 'var(--error)' : 'var(--success)'],
                ['智力', s.stats.intellect, 'var(--primary)'],
                ['情商', s.stats.eq, 'var(--chart-3)'],
                ['魅力', s.stats.charm, 'var(--chart-4)'],
                ['心态', s.stats.mood, s.stats.mood <= 25 ? 'var(--error)' : 'var(--chart-2)']
              ].map(([lbl, val, col]) => `
                <div class="subtle-box" style="padding:6px 7px;">
                  <div class="flex items-center justify-between text-xs">
                    <span class="muted">${lbl}</span>
                    <strong class="tabular">${val}</strong>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${clamp(val, 0, 100)}%;background:${col};"></div></div>
                </div>
              `).join('')}
            </div>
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

        <main class="fade-in">${body}</main>
      </div>
    `;
  }

  function buildKeyAffairs(s) {
    const items = [];
    // 未满18岁专属重要事务：家庭背景、零花钱理财与下个升学大考倒计时
    if (s.age < 18) {
      const nextMile = s.age < 3 ? '3岁入幼儿园' : (s.age < 6 ? '6岁幼升小' : (s.age < 12 ? '12岁小升初' : (s.age < 15 ? '15岁中考分流' : '18岁高考/解锁买房买车创业')));
      items.push({
        icon: '🎓', title: '学业与升学', desc: `${s.education.level} · ${s.education.schoolName}`,
        tag: `智力 ${s.stats.intellect}`, tone: 'badge-primary', tab: 'chronicle', sub: 'charts'
      });
      items.push({
        icon: '🏁', title: '下个关键节点', desc: nextMile,
        tag: '成长目标', tone: 'badge-warning', tab: 'chronicle', sub: 'logs'
      });
      items.push({
        icon: '👨‍👩‍👧', title: '原生家庭', desc: `${s.city.name} · ${s.origin.label}（家底${fmtMoneyShort(s.origin.familyAssets)}）`,
        tag: `亲密 ${s.parents.relation}`, tone: 'badge-success', tab: 'family', sub: ''
      });
      items.push({
        icon: '📈', title: s.age >= 12 ? '股市与今日情报' : '零花钱与基金',
        desc: `现金 ${fmtMoneyShort(s.finance.cash)} · 股基 ${fmtMoneyShort(getStockValue(s) + getFundValue(s))}`,
        tag: s.age >= 12 ? `📡 ${(s.finance.marketIntel || []).length}条新快讯` : '买基金/看情报',
        tone: s.age >= 12 ? 'badge-warning' : 'badge-primary', tab: 'finance', sub: 'market'
      });
      if (s.age >= 16) {
        items.push({
          icon: '🚀', title: '草根轻创 (已解锁)', desc: s.finance.ventures.length ? `已创办 ${s.finance.ventures.length} 家公司` : '小吃车/接单/MCN 16岁起航',
          tag: '去创业', tone: 'badge-success', tab: 'finance', sub: 'startup'
        });
      }
      return items;
    }

    // 1. 买房置业动态
    const studioDown = roundInt(getHousePrice(s, HOUSE_CATALOG[0]) * 0.3);
    const houseCount = s.assets.houses.length;
    {
      let hStatus = houseCount > 0 ? `名下 ${houseCount} 套 · 估值 ${fmtMoneyShort(getHouseValue(s))}` : '暂未购房（租房中）';
      let hTag = houseCount > 0 ? (getSchoolHouseBonus(s) >= 15 ? '含学区房' : '查看房产') : (s.finance.cash >= studioDown ? '可3成上车!' : `首付需${fmtMoneyShort(studioDown)}`);
      let hTone = (!houseCount && s.finance.cash >= studioDown) || s.economy === 'recession' ? 'badge-warning' : (houseCount > 0 ? 'badge-success' : 'badge-muted');
      if (s.economy === 'recession' && s.finance.cash >= studioDown) hTag = '📉 抄底好时机';
      items.push({ icon: '🏠', title: '买房置业', desc: hStatus, tag: hTag, tone: hTone, tab: 'shop', sub: 'house' });
    }
    // 2. 买车出行动态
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
    // 3. 配偶/相亲动态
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
    // 4. 工作/学业动态
    if (s.career.hasJob && !s.career.isRetired) {
      const tr = CAREER_TRACKS[s.career.trackId] || CAREER_TRACKS.industry;
      const nearPromo = s.career.level < tr.levels.length - 1 && s.career.performance >= 70;
      items.push({
        icon: '💼', title: '工作事业', desc: `${s.career.title} · 季薪${fmtMoneyShort(s.career.quarterlySalary)}`,
        tag: nearPromo ? '🔥 冲刺晋升!' : '可转赛道',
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
    // 5. 创业与投资动态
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
    // 6. 子女成长动态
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
    const fb = s.flags.lastQuarterFeedback;
    const yr = s.quarter === 1 ? s.flags.lastYearReport : null;
    const cyc = ECONOMY_CYCLES[s.economy];
    const affairs = buildKeyAffairs(s);
    const majorHighlights = s.logs.filter(isMajorLog).slice(0, 7);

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
              <div class="flex gap-1">
                <button onclick="window.LIFE.fastForwardYear()" class="btn btn-ghost btn-sm">⏩ 过1年</button>
                <button onclick="window.LIFE.fastForwardToMilestone()" class="btn btn-ghost btn-sm" title="稳健推进至下个考试/节点或最多5年">⚡ 跳至大节点</button>
              </div>
            ` : `<span class="text-xs font-bold text-warning">⚡ 重要人生节点 · 请亲自决定</span>`}
          </div>

          ${yr ? `
            <div class="card p-3 space-y-1 text-xs" style="border-color:var(--primary-border);">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong class="text-primary">🎆 ${yr.year}年（${yr.age}岁）年度收官总结</strong>
                <strong class="tabular ${yr.nwDiff >= 0 ? 'text-success' : 'text-error'}">
                  净资产 ${yr.nwDiff >= 0 ? '+' : ''}${fmtMoney(yr.nwDiff)}
                </strong>
              </div>
              <div class="flex flex-wrap gap-3 muted tabular">
                <span>年收入 <strong style="color:var(--fg)">${fmtMoney(yr.income)}</strong></span>
                <span>年支出 <strong style="color:var(--fg)">${fmtMoney(yr.expense)}</strong></span>
                <span>年末净资产 <strong class="text-primary">${fmtMoney(yr.netWorth)}</strong></span>
              </div>
            </div>
          ` : ''}

          ${fb && fb.incident ? `
            <div class="card p-3 space-y-1 text-xs" style="border-color:${fb.incident.good ? 'var(--success-border)' : 'var(--error-border)'};background:${fb.incident.good ? 'var(--success-soft)' : 'var(--error-soft)'};">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong class="${fb.incident.good ? 'text-success' : 'text-error'}">${fb.incident.good ? '✨ 随机奇遇' : '⚠️ 突发意外/事故'}：${escapeHtml(fb.incident.title)}</strong>
                <span class="badge ${fb.incident.good ? 'badge-success' : 'badge-error'}">${escapeHtml(fb.incident.impact)}</span>
              </div>
              <div class="leading-relaxed">${escapeHtml(fb.incident.text)}</div>
            </div>
          ` : ''}

          ${fb ? `
            <div class="subtle-box p-3 space-y-1 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong>上季结果（${fb.age}岁Q${fb.quarter} · ${escapeHtml(fb.choiceTitle)}）</strong>
                <strong class="tabular ${fb.nwDiff >= 0 ? 'text-success' : 'text-error'}">
                  ${fb.nwDiff >= 0 ? '+' : ''}${fmtMoney(fb.nwDiff)}
                </strong>
              </div>
              <p class="muted leading-relaxed" style="margin:0;">${escapeHtml(fb.resultText)}</p>
              <div class="flex flex-wrap gap-1 mt-1">
                ${fb.deltas ? `<span class="badge badge-primary">${escapeHtml(fb.deltas)}</span>` : ''}
                ${(fb.cashflow.detail || []).slice(0, 5).map(d => `<span class="badge badge-muted tabular">${escapeHtml(d)}</span>`).join('')}
              </div>
            </div>
          ` : ''}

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
                return `
                  <button onclick="window.LIFE.choose(${idx})" ${isDisabled ? 'disabled' : ''} class="choice-card">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="font-bold text-base">${idx + 1}. ${escapeHtml(ch.title)}</span>
                      <span class="badge ${isDisabled ? 'badge-error' : 'badge-muted'}">${isDisabled ? escapeHtml(tip) : escapeHtml(ch.tag || '推荐')}</span>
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
              <h3 class="text-sm font-bold" style="margin:0;">📌 本世重要大事记</h3>
              <button onclick="window.LIFE.jumpTo('chronicle','logs')" class="btn btn-ghost btn-sm" style="padding:3px 9px;">完整履历 →</button>
            </div>
            ${majorHighlights.length === 0 ? `
              <div class="subtle-box p-3 text-xs muted">买房、买车、婚恋、升职、创业上市及重大意外都会精选展示在这里。</div>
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
              <div class="grid grid-4 gap-1">
                <button onclick="window.LIFE.depositDemand(Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">存25%</button>
                <button onclick="window.LIFE.depositDemand(Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">存50%</button>
                <button onclick="window.LIFE.withdrawDemand(Math.round(window.LIFE.getDemand()*0.5))" class="btn btn-ghost btn-sm">取一半</button>
                <button onclick="window.LIFE.withdrawDemand(window.LIFE.getDemand())" class="btn btn-ghost btn-sm">全取</button>
              </div>
            </div>
            <div class="grid grid-auto-2 gap-2 text-xs">
              <div class="subtle-box p-3 space-y-2">
                <div class="flex justify-between font-bold"><span>1年期定存</span><span class="text-success">${r1}%</span></div>
                <div class="grid grid-3 gap-1">
                  <button onclick="window.LIFE.buyTermDeposit(1,50000)" class="btn btn-ghost btn-sm">5万</button>
                  <button onclick="window.LIFE.buyTermDeposit(1,Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">25%</button>
                  <button onclick="window.LIFE.buyTermDeposit(1,Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">50%</button>
                </div>
              </div>
              <div class="subtle-box p-3 space-y-2">
                <div class="flex justify-between font-bold"><span>3年大额存单</span><span class="text-success">${r3}%</span></div>
                <div class="grid grid-3 gap-1">
                  <button onclick="window.LIFE.buyTermDeposit(3,100000)" class="btn btn-ghost btn-sm">10万</button>
                  <button onclick="window.LIFE.buyTermDeposit(3,Math.round(window.LIFE.getCash()*0.25))" class="btn btn-ghost btn-sm">25%</button>
                  <button onclick="window.LIFE.buyTermDeposit(3,Math.round(window.LIFE.getCash()*0.5))" class="btn btn-ghost btn-sm">50%</button>
                </div>
              </div>
            </div>
            ${s.finance.termDeposits.length ? `<div class="space-y-1">${s.finance.termDeposits.map(d => `<div class="subtle-box px-3 py-2 flex justify-between text-xs tabular"><span>${d.name} ${(d.annualRate * 100).toFixed(2)}%</span><span><strong>${fmtMoney(d.principal)}</strong> · 剩${d.quartersLeft}季</span></div>`).join('')}</div>` : ''}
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
                <div class="text-right"><div class="muted">证券账户</div><strong>${s.age >= 18 ? '✅ 本人实盘' : (s.age >= 12 ? '👦 监护代持' : '🔒 12岁开股')}</strong></div>
              </div>
            </div>
          </div>

          <!-- 今日财经快讯与真伪核查局 -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold" style="margin:0;">📡 今日财经快讯 · 真伪博弈情报局</h3>
                <div class="text-xs muted mt-1">市场充满不确定性：真消息也可能<strong>见光死 / 提前消化</strong>，假小作文也可能遇到<strong>游资将错就错</strong>；高价请机构尽调同样有误判风险，切忌盲目梭哈！</div>
              </div>
              <span class="badge badge-warning">第 ${s.finance.marketDay} 交易日实时情报</span>
            </div>

            <div class="grid grid-auto-2 gap-3 text-xs">
              ${s.finance.marketIntel.map(item => {
                const isBull = item.dir === 'bull';
                const cardCls = item.status === 'verified_pro'
                  ? (item.guessedTruth ? 'intel-true' : 'intel-fake')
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
                        <button onclick="window.LIFE.verifyIntel('${item.id}','free')" class="btn btn-ghost btn-sm">🧠 自行研判 (免费)</button>
                      ` : ''}
                      ${item.status !== 'verified_pro' ? `
                        <button onclick="window.LIFE.verifyIntel('${item.id}','pro')" class="btn btn-primary btn-sm">🔍 付费机构尽调 (${fmtMoneyShort(proFee)} · 仍存误判)</button>
                      ` : `<span class="badge badge-primary">📋 已购机构研报 (置信~${item.confidence || 82}%)</span>`}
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
                <h3 class="text-base font-bold" style="margin:0;">📈 股票大厅（16只精选标的 · ${s.age >= 12 ? '点击名称看走势图' : '12岁开启监护账户'}）</h3>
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
                  const locked = s.age < 12;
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
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.1)" ${locked ? 'disabled' : ''} class="trade-btn buy">买10%</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.25)" ${locked ? 'disabled' : ''} class="trade-btn buy">买25%</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','buy',0.5)" ${locked ? 'disabled' : ''} class="trade-btn buy-strong">半仓</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','sell',0.5)" ${locked || st.shares <= 0 ? 'disabled' : ''} class="trade-btn sell">卖半</button>
                        <button onclick="window.LIFE.tradeStock('${st.id}','sell',1)" ${locked || st.shares <= 0 ? 'disabled' : ''} class="trade-btn sell">清仓</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <!-- 基金超市（10只全品类基金 + 分类筛选） -->
          <div class="card p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold" style="margin:0;">📊 基金超市（10只全品类 · 全年龄段可买）</h3>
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
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.15)" class="trade-btn buy">买15%</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.35)" class="trade-btn buy">买35%</button>
                      <button onclick="window.LIFE.tradeFund('${f.id}','buy',0.6)" class="trade-btn buy-strong">重仓</button>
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
              <h3 class="text-base font-bold" style="margin:0;">🚀 我创办的企业（${s.finance.ventures.length}/5）</h3>
              <div class="space-y-3">
                ${s.finance.ventures.map(v => {
                  const mktCost = roundInt(Math.max(8000, Math.min(350000, v.valuation * 0.08)));
                  return `
                    <div class="quote-card text-xs">
                      <div class="flex flex-wrap justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-1"><strong class="text-base">${escapeHtml(v.name)}</strong><span class="badge badge-primary">${v.industry}</span><span class="badge badge-warning">${stages[v.stage]}</span>${(v.marketingBoost || 0) > 0.2 ? `<span class="badge badge-success">🔥 流量热度 +${Math.round(v.marketingBoost * 12)}%</span>` : ''}</div>
                        <div class="tabular">估值 <strong class="text-primary">${fmtMoney(v.valuation)}</strong> · 持股${v.equity}%</div>
                      </div>
                      <div class="muted tabular">运营 ${v.quartersActive} 季 · ${v.fundedRound} 轮融资 · <strong class="${v.lastProfit >= 0 ? 'text-success' : 'text-error'}">上季 ${v.lastProfit >= 0 ? '+' : ''}${fmtMoney(v.lastProfit)}</strong></div>
                      <div class="flex flex-wrap gap-2">
                        <button onclick="window.LIFE.ventureAction('${v.id}','invest')" class="btn btn-primary btn-sm">扩产研发 (${fmtMoneyShort(roundInt(Math.max(20000, v.valuation * 0.16)))})</button>
                        <button onclick="window.LIFE.ventureAction('${v.id}','marketing')" class="btn btn-ghost btn-sm">📣 营销破圈 (${fmtMoneyShort(mktCost)})</button>
                        ${!v.isIPO ? `
                          <button onclick="window.LIFE.ventureAction('${v.id}','fundraise')" class="btn btn-ghost btn-sm">💼 路演融资</button>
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
              <h3 class="text-base font-bold" style="margin:0;">💡 18条多元创业赛道（草根16岁起航 · 科技直冲IPO）</h3>
              <span class="text-xs muted">最多同时掌舵 5 家公司</span>
            </div>

            <div class="filter-pills">
              ${STARTUP_CATEGORIES.map(c => `
                <button onclick="window.LIFE.setStartupFilter('${c.id}')" class="fpill ${stFilter === c.id ? 'active' : ''}">${c.label}</button>
              `).join('')}
            </div>

            <div class="grid grid-auto-3 gap-3">
              ${filteredStartups.map(tpl => {
                const minAge = tpl.minAge || 18;
                const okStat = s.stats.intellect >= tpl.minInt && s.stats.eq >= tpl.minEq;
                const can = s.age >= minAge && okStat && s.finance.cash >= tpl.cost && s.finance.ventures.length < 5;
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
                    <button onclick="window.LIFE.launchStartup('${tpl.id}')" ${can ? '' : 'disabled'} class="btn btn-primary w-full">${s.age < minAge ? `需满${minAge}岁启动` : (!okStat ? '能力未达标' : (s.finance.cash < tpl.cost ? '启动金不足' : (s.finance.ventures.length >= 5 ? '已达5家上限' : '注册公司创业')))}</button>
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
    const s = state, sub = s.shopSubTab || 'house';
    let body = '';
    if (sub === 'house') {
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

    return `
      <div class="space-y-3">
        <div class="subtabs">
          ${[['house', '🏠 房产置业'], ['car', '🚗 爱车展厅'], ['life', '✨ 品质养生养老']].map(([id, lbl]) => `
            <button onclick="window.LIFE.setShopSub('${id}')" class="btn btn-sm ${sub === id ? 'btn-primary' : 'btn-ghost'}">${lbl}</button>
          `).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderFamilyTab() {
    const s = state, p = s.romance.partner, anyParent = s.parents.fatherAlive || s.parents.motherAlive;
    return `
      <div class="space-y-4">
        <div class="card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div class="flex items-center gap-2"><strong class="text-sm">🏡 原生家庭 · ${s.origin.label}</strong><span class="badge badge-muted">亲密 ${s.parents.relation}</span></div>
            <div class="muted mt-1">
              父：${s.parents.fatherAlive ? `${s.parents.fatherAge}岁 ${s.origin.fatherJob}` : '已故'} ｜
              母：${s.parents.motherAlive ? `${s.parents.motherAge}岁 ${s.origin.motherJob}` : '已故'}
            </div>
          </div>
          ${anyParent ? `
            <div class="flex gap-2">
              <button onclick="window.LIFE.visitParents(false)" class="btn btn-ghost btn-sm">回家探望</button>
              <button onclick="window.LIFE.visitParents(true)" ${s.finance.cash < 10000 ? 'disabled' : ''} class="btn btn-primary btn-sm">孝敬¥1万</button>
            </div>
          ` : ''}
        </div>

        ${s.age < 18 ? `
          <div class="card p-5 text-center space-y-2"><div class="text-2xl">🌸</div><div class="font-bold">满 18 岁解锁恋爱与相亲广场</div><div class="text-xs muted">先好好读书长身体，好缘分在大学和成人世界等你！</div></div>
        ` : (p ? `
          <div class="card p-4 space-y-4">
            <div class="flex flex-wrap justify-between gap-2">
              <div>
                <div class="flex items-center gap-2"><strong class="text-lg">${escapeHtml(p.name)}</strong><span class="badge ${s.romance.status === 'married' ? 'badge-success' : 'badge-primary'}">${s.romance.status === 'married' ? `已婚 · 携手${Math.floor(s.romance.marriedQuarters / 4)}年` : `热恋${s.romance.datingQuarters}季`}</span></div>
                <div class="text-xs muted mt-1">${p.gender} · ${p.age}岁 · ${p.job} · ${p.source}</div>
              </div>
              <div class="text-right"><div class="text-xs muted">感情值</div><div class="text-lg font-extrabold tabular text-primary">${p.affection}/100</div></div>
            </div>
            <div class="grid grid-auto-2 gap-2 text-xs">
              <div class="subtle-box p-3"><div class="muted">家庭条件</div><div class="font-bold text-sm mt-1">${p.familyLabel}</div><div class="muted mt-1">${p.familyDesc}</div></div>
              <div class="subtle-box p-3"><div class="muted">对象年收入</div><div class="font-bold text-sm tabular text-success mt-1">${fmtMoney(p.quarterlyIncome * 4)} / 年</div><div class="muted mt-1">婚后按季并入家庭账本</div></div>
              <div class="subtle-box p-3"><div class="muted">对你的支持度</div><div class="font-bold text-sm tabular text-primary mt-1">${p.support} / 100</div><div class="muted mt-1">${p.support >= 75 ? '神仙队友，事业创业强力加持！' : (p.support >= 55 ? '相互扶持稳健同行' : '需多沟通磨合')}</div></div>
              <div class="subtle-box p-3"><div class="muted">性格 · 颜值 ${p.beauty}</div><div class="font-bold text-sm mt-1">${p.personality}</div><div class="muted mt-1">${p.personalityDesc}</div></div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button onclick="window.LIFE.partnerInteract('date')" class="btn btn-ghost btn-sm">🍽️ 约会(¥2千)</button>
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
              <div><h3 class="text-base font-bold" style="margin:0;">💘 缘分邂逅与相亲广场</h3><div class="text-xs muted">家境、收入、支持度、性格一目了然</div></div>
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
                      <div><strong class="text-sm">${escapeHtml(c.name)} · ${c.age}岁 · ${c.job}</strong><div class="muted">${c.source} · 颜值 ${c.beauty}</div></div>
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
          <div><strong class="text-sm">👶 子女养育与成长</strong> <span class="muted">当前房产学区加成 <strong class="text-primary">+${sb}</strong></span></div>
          ${s.romance.status === 'married' && s.children.length < 3 ? `<button onclick="window.LIFE.partnerInteract('baby')" class="btn btn-primary btn-sm">+ 备孕生娃(¥1.8万)</button>` : ''}
        </div>
        ${s.children.length === 0 ? `<div class="card p-5 text-center space-y-2"><div class="text-2xl">🍼</div><div class="font-bold">目前还没有孩子</div><div class="text-xs muted">结婚后可备孕迎来宝宝，全程见证上学、高考、成家与养老反哺！</div></div>` : `
          <div class="grid grid-auto-2 gap-3">
            ${s.children.map(c => `
              <div class="card p-4 space-y-3 text-xs">
                <div class="flex justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1"><strong class="text-base">${escapeHtml(c.name)}</strong><span class="badge badge-muted">${c.gender}·${c.age}岁</span><span class="badge badge-primary">${c.talent}</span></div>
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
                <div class="flex flex-wrap gap-2">
                  <button onclick="window.LIFE.accompanyChild('${c.id}')" class="btn btn-ghost btn-sm">💬 陪伴辅导</button>
                  ${c.age >= 22 && !c.helpedHouse ? `<button onclick="window.LIFE.helpChildHouse('${c.id}')" class="btn btn-primary btn-sm">🏠 资助婚房(${fmtMoneyShort(roundInt(350000 * s.city.houseMult * 0.75))})</button>` : (c.helpedHouse ? '<span class="badge badge-success">✓ 已资助安家</span>' : '')}
                </div>
              </div>
            `).join('')}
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
            <div class="subtle-box p-3"><div class="muted">出身起点</div><strong class="text-sm">${s.city.name}·${s.origin.label}</strong></div>
            <div class="subtle-box p-3"><div class="muted">巅峰 / 终局净资产</div><strong class="text-sm tabular text-primary">${fmtMoney(ev.peakNW)}</strong> <span class="muted">（终局 ${fmtMoney(nw)}）</span></div>
            <div class="subtle-box p-3"><div class="muted">学历与职位</div><strong class="text-sm">${s.education.level} · ${s.career.title}</strong></div>
            <div class="subtle-box p-3"><div class="muted">家庭与传承</div><strong class="text-sm">${s.children.length}子女 · ${s.assets.houses.length}套房 · ${s.achievements.length}成就</strong></div>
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

  // -------------------- 6槽位存取档 + 跨设备存档码弹窗 --------------------
  function openSaveModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const slots = getSaveSlots();
    const hasCur = Boolean(state && state.phase === 'playing');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-4 fade-in">
          <div class="flex items-center justify-between divider-b">
            <div>
              <h3 class="text-base font-bold" style="margin:0;">💾 多槽位存档 / 读档中心</h3>
              <div class="text-xs muted">随时保存人生分支，换手机可用下方「存档码」免VPN同步</div>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm">关闭</button>
          </div>

          ${hasCur ? `
            <div class="subtle-box p-3 space-y-2 text-xs">
              <div class="font-bold">当前进度：${escapeHtml(state.name)} · ${state.age}岁 ${QUARTERS[state.quarter]} · 净资产 ${fmtMoney(calcNetWorth(state))}</div>
              <input id="save-note-input" class="input" maxlength="22" placeholder="可选：给本次存档起个备注（如：18岁高考前 / 30岁创业前）" />
            </div>
          ` : ''}

          <div class="grid grid-auto-2 gap-2 text-xs">
            ${slots.map((slot, idx) => `
              <div class="subtle-box p-3 flex flex-col justify-between gap-2">
                <div>
                  <div class="flex justify-between items-center">
                    <span class="badge badge-primary">槽位 ${idx + 1}</span>
                    <span class="muted">${slot ? slot.savedAt : '空闲'}</span>
                  </div>
                  ${slot ? `
                    <div class="font-bold text-sm mt-1 truncate">${escapeHtml(slot.note)}</div>
                    <div class="muted tabular">${escapeHtml(slot.summary.name)} · ${slot.summary.age}岁Q${slot.summary.quarter} · ${fmtMoney(slot.summary.netWorth)}</div>
                  ` : `<div class="muted mt-2">空存档槽，点击下方存入当前人生</div>`}
                </div>
                <div class="flex gap-1">
                  ${hasCur ? `<button onclick="window.LIFE.saveToSlot(${idx})" class="btn btn-primary btn-sm flex-1">${slot ? '覆盖存入' : '存入此处'}</button>` : ''}
                  ${slot ? `<button onclick="window.LIFE.loadFromSlot(${idx})" class="btn btn-ghost btn-sm flex-1">读取</button><button onclick="window.LIFE.deleteSlot(${idx})" class="btn btn-danger btn-sm">删</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>

          <div class="divider-t space-y-2 text-xs">
            <div class="font-bold">📱 跨手机同步（存档码 / JSON 文件 · 无需 VPN & 无需登录）</div>
            <textarea id="save-code-box" rows="2" class="input" placeholder="点击「复制存档码」生成，或在此粘贴另一台手机发来的 RJ100:... 存档码后点击导入"></textarea>
            <div class="flex flex-wrap gap-2">
              ${hasCur ? `<button onclick="window.LIFE.copySaveCode()" class="btn btn-primary btn-sm">📋 复制当前存档码</button>` : ''}
              <button onclick="window.LIFE.importSaveCode()" class="btn btn-ghost btn-sm">📥 粘贴存档码读档</button>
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
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in">
          <div class="flex items-center justify-between divider-b">
            <div><h3 class="text-base font-bold" style="margin:0;">🔄 职业赛道转换大厅</h3><div class="text-xs muted">跨行转轨按当前学历能力重新定级</div></div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm">关闭</button>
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
    const isStock = type === 'stock';
    const item = isStock ? state.finance.stocks.find(x => x.id === id) : state.finance.funds.find(f => f.id === id);
    if (!item) return;
    const price = isStock ? item.price : item.nav;
    const decimals = isStock ? 2 : 3;
    const pos = item.lastChange >= 0;
    const val = roundInt(item.shares * price);
    const pnl = item.shares > 0 ? roundInt(item.shares * (price - item.avgCost)) : 0;
    const pnlPct = item.shares > 0 && item.avgCost > 0 ? ((price - item.avgCost) / item.avgCost * 100) : 0;
    const locked = isStock && state.age < 12;
    const relIntel = (state.finance.marketIntel || []).filter(i => i.targetType === type && i.targetId === id);
    const proFee = getProVerifyFee(state);
    const tradeFn = isStock ? 'tradeStock' : 'tradeFund';

    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this) window.LIFE.closeModal()">
        <div class="modal-box space-y-3 fade-in">
          <div class="flex items-start justify-between gap-2 divider-b">
            <div>
              <div class="flex flex-wrap items-center gap-1">
                <h3 class="text-lg font-extrabold" style="margin:0;">${escapeHtml(item.name)}</h3>
                ${isStock ? `<span class="badge badge-muted">${item.code}</span><span class="badge badge-primary">${item.sector}</span>` : `<span class="badge badge-primary">${item.risk}</span>`}
              </div>
              <div class="text-xs muted mt-1">${escapeHtml(item.desc)}</div>
            </div>
            <button onclick="window.LIFE.closeModal()" class="btn btn-ghost btn-sm">关闭</button>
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
                <div class="intel-card ${inf.status === 'verified_pro' ? (inf.guessedTruth ? 'intel-true' : 'intel-fake') : (inf.dir === 'bull' ? 'intel-bull' : 'intel-bear')}">
                  <div class="flex flex-wrap items-center gap-1">
                    <span class="${inf.dir === 'bull' ? 'pill-up' : 'pill-down'}">${inf.dir === 'bull' ? '🔥 今日利好传闻' : '❄️ 今日利空预警'}</span>
                    <span class="badge badge-muted">${escapeHtml(inf.source)}</span>
                  </div>
                  <div class="font-bold">${escapeHtml(inf.headline)}</div>
                  <div class="muted">${escapeHtml(inf.detail)}</div>
                  ${inf.verifyNote ? `<div class="subtle-box px-3 py-2 font-semibold" style="background:var(--card);">${escapeHtml(inf.verifyNote)}</div>` : ''}
                  <div class="flex flex-wrap gap-1">
                    ${inf.status === 'unverified' ? `<button onclick="window.LIFE.verifyIntel('${inf.id}','free'); window.LIFE.openAssetModal('${type}','${id}')" class="btn btn-ghost btn-sm">🧠 自行研判 (免费)</button>` : ''}
                    ${inf.status !== 'verified_pro' ? `<button onclick="window.LIFE.verifyIntel('${inf.id}','pro'); window.LIFE.openAssetModal('${type}','${id}')" class="btn btn-primary btn-sm">🔍 付费机构尽调 (${fmtMoneyShort(proFee)} · 仍存误判)</button>` : `<span class="badge badge-primary">📋 已购机构研报 (置信~${inf.confidence || 82}%)</span>`}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div class="space-y-1 text-xs">
            <div class="muted">${locked ? '🔒 需满12岁开启监护人证券账户后可买卖个股' : '快捷下单（买入按当前可用现金比例，卖出按当前持仓比例）：'}</div>
            <div class="trade-grid">
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.15); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy">买15%</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.35); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy">买35%</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','buy',0.99); window.LIFE.openAssetModal('${type}','${id}')" ${locked ? 'disabled' : ''} class="trade-btn buy-strong">全仓梭哈</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','sell',0.5); window.LIFE.openAssetModal('${type}','${id}')" ${locked || item.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">卖出一半</button>
              <button onclick="window.LIFE.${tradeFn}('${id}','sell',1); window.LIFE.openAssetModal('${type}','${id}')" ${locked || item.shares <= 0.001 ? 'disabled' : ''} class="trade-btn sell">全部清仓</button>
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

  function closeModal() { const r = document.getElementById('modal-root'); if (r) r.innerHTML = ''; }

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
      draftBirth.gender = g; draftBirth.name = randomFullName(g); render();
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
      draftBirth.stats[k] = clamp(roundInt(Number(val)), 30, 95);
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
    setTab: (id) => { if (state) { state.tab = id; window.scrollTo(0, 0); render(); } },
    setFinanceSub: (id) => { if (state) { state.financeSubTab = id; render(); } },
    setShopSub: (id) => { if (state) { state.shopSubTab = id; render(); } },
    setChronicleSub: (id) => { if (state) { state.chronicleSubTab = id; render(); } },
    setLogFilter: (f) => { if (state) { state.logFilter = f; render(); } },
    setStockFilter: (f) => { if (state) { state.stockFilter = f; render(); } },
    setFundFilter: (f) => { if (state) { state.fundFilter = f; render(); } },
    setEntityFilter: (f) => { if (state) { state.entityFilter = f; render(); } },
    setStartupFilter: (f) => { if (state) { state.startupFilter = f; render(); } },
    jumpTo: (tab, sub) => {
      if (!state) return;
      state.tab = tab;
      if (tab === 'finance' && sub) state.financeSubTab = sub;
      if (tab === 'shop' && sub) state.shopSubTab = sub;
      if (tab === 'chronicle' && sub) state.chronicleSubTab = sub;
      window.scrollTo(0, 0);
      render();
    },
    choose: (idx) => executeChoice(idx),
    fastForwardYear,
    fastForwardToMilestone,
    depositDemand, withdrawDemand, buyTermDeposit, takeLoan, repayLoanFull,
    verifyIntel, pulseMarketDay, openAssetModal,
    tradeFund, tradeStock, buyEntity, setEntityStrategy, upgradeEntity, sellEntity,
    launchStartup, ventureAction,
    buyHouse, toggleHouseRent, sellHouse, buyCar, sellCar, buyLifestyleItem,
    refreshMatch: refreshMatchCandidates, pursue: pursueCandidate, partnerInteract, visitParents,
    setChildStyle: setChildEduStyle, accompanyChild, helpChildHouse,
    openSaveModal, saveToSlot, loadFromSlot, deleteSlot, copySaveCode, importSaveCode, exportJsonFile, importJsonFile,
    openCareerModal, closeModal, switchCareer,
    __debugState: () => state
  };

  window.addEventListener('resize', () => { if (state && (state.tab === 'chronicle' || state.phase === 'dead')) drawCharts(); });

  initTheme();
  draftBirth = generateDraftBirth();
  render();
})();
