(() => {
  'use strict';

  // =========================================================================
  // 人间百年 v2.2 扩展数据与动态内容库（零外链纯原生）
  // 1) 10只基金  2) 16只股票  3) 每日财经情报与真伪验证模板
  // 4) 18处实体产业  5) 18条创业赛道  6) 全年龄段非重复行动卡池
  // =========================================================================

  const FUND_CATEGORIES = [
    { id: 'all', label: '全部基金' },
    { id: 'bond', label: '稳健固收' },
    { id: 'index', label: '宽基/海外' },
    { id: 'sector', label: '行业主题' },
    { id: 'hedge', label: '黄金/量化' }
  ];

  const FUND_CATALOG = [
    { id: 'money_plus', cat: 'bond', name: '货币增强宝', risk: '极低风险', desc: '类余额宝现金管理工具，几乎零回撤，随买随卖吃稳息', nav: 1.00, vol: 0.004, beta: 0.05, baseYield: 0.0055 },
    { id: 'bond', cat: 'bond', name: '安稳纯债基金', risk: '低风险', desc: '主投国债与高等级信用债，熊市避风港、稳健打底', nav: 1.00, vol: 0.014, beta: 0.16, baseYield: 0.0085 },
    { id: 'dividend_etf', cat: 'index', name: '中证红利低波ETF', risk: '中低风险', desc: '精选高股息央国企，抗跌耐打，长线复利极稳', nav: 1.00, vol: 0.048, beta: 0.55, baseYield: 0.0115 },
    { id: 'hs300', cat: 'index', name: '沪深300宽基ETF', risk: '中风险', desc: '一键买下A股核心蓝筹资产，跟随宏观周期稳步起伏', nav: 1.00, vol: 0.072, beta: 0.95, baseYield: 0.012 },
    { id: 'gold_etf', cat: 'hedge', name: '黄金避险ETF', risk: '中风险', desc: '乱世买黄金！滞胀与衰退期往往逆势飙升，绝佳对冲仓位', nav: 1.00, vol: 0.068, beta: -0.35, baseYield: 0.010, antiCycle: true },
    { id: 'quant_hedge', cat: 'hedge', name: '量化中性对冲专享', risk: '中风险', desc: '多空因子对冲大盘涨跌，追求独立阿尔法绝对收益', nav: 1.00, vol: 0.055, beta: 0.15, baseYield: 0.0135 },
    { id: 'nasdaq_qdii', cat: 'index', name: '全球科技纳指QDII', risk: '中高风险', desc: '跨市场配置全球科技巨头，长期成长性强但受汇率与利率波动', nav: 1.00, vol: 0.105, beta: 0.85, baseYield: 0.018 },
    { id: 'med_cons', cat: 'sector', name: '消费医疗精选混合', risk: '中高风险', desc: '聚焦国民大消费与创新药，长坡厚雪穿越周期', nav: 1.00, vol: 0.098, beta: 1.12, baseYield: 0.0145 },
    { id: 'nev_mfg', cat: 'sector', name: '新能与高端制造基', risk: '高风险', desc: '重仓电动车、光伏、工业机器人，景气周期弹性惊人', nav: 1.00, vol: 0.145, beta: 1.32, baseYield: 0.017 },
    { id: 'ai_tech', cat: 'sector', name: '硬科技与AI算力基', risk: '高风险', desc: '最锋利的矛！牛市翻倍、熊市腰斩，高风险高赔率', nav: 1.00, vol: 0.165, beta: 1.48, baseYield: 0.020 }
  ];

  const STOCK_CATEGORIES = [
    { id: 'all', label: '全部股票' },
    { id: 'bluechip', label: '蓝筹红利' },
    { id: 'tech', label: '科技AI' },
    { id: 'mfg', label: '新能智造' },
    { id: 'consumer', label: '医药潮玩' },
    { id: 'spec', label: '资源/妖股' },
    { id: 'held', label: '仅看持仓' }
  ];

  const STOCK_CATALOG = [
    { id: 'maotai', cat: 'bluechip', code: '600519', name: '国酒茅龙', sector: '白酒龙头', pe: 26, price: 168.0, vol: 0.085, beta: 0.85, div: 0.007, desc: '现金牛护城河，价值投资者的信仰，毛利冠绝全市场' },
    { id: 'bank', cat: 'bluechip', code: '601398', name: '红利大行', sector: '高息银行', pe: 5.8, price: 6.4, vol: 0.042, beta: 0.38, div: 0.013, desc: '每年稳定派息，熊市避风港、养老吃息压舱石' },
    { id: 'hydro', cat: 'bluechip', code: '600900', name: '长江水电', sector: '公用防御', pe: 17, price: 24.5, vol: 0.048, beta: 0.30, div: 0.010, desc: '水来印钞机！现金流稳如泰山，大盘暴跌时常逆势收红' },
    { id: 'dairy', cat: 'bluechip', code: '600887', name: '牧源乳业', sector: '大众消费', pe: 19, price: 29.8, vol: 0.068, beta: 0.72, div: 0.008, desc: '国民刚需乳企，业绩稳健、分红慷慨' },
    { id: 'chip', cat: 'tech', code: '688981', name: '华芯半导体', sector: '国产芯片', pe: 62, price: 46.0, vol: 0.175, beta: 1.45, div: 0.001, desc: '国产替代旗手，政策与周期共振时波动剧烈' },
    { id: 'tech', cat: 'tech', code: '00700', name: '企鹅互联', sector: '互联网巨头', pe: 21, price: 112.0, vol: 0.125, beta: 1.15, div: 0.004, desc: '社交游戏AI全生态，常年大手笔回购分红' },
    { id: 'llm_ai', cat: 'tech', code: '300888', name: '星辰大模型', sector: 'AI大模型', pe: 95, price: 68.5, vol: 0.22, beta: 1.55, div: 0.000, desc: 'AIGC热门龙头，每次发新版模型都会引爆涨停潮或大面' },
    { id: 'optical', cat: 'tech', code: '300308', name: '旭光通信', sector: '算力光模块', pe: 48, price: 94.0, vol: 0.195, beta: 1.42, div: 0.002, desc: '全球AI算力卖水人，海外大单落地即业绩暴增' },
    { id: 'ev', cat: 'mfg', code: '002594', name: '新能车王', sector: '新能源车', pe: 24, price: 88.0, vol: 0.14, beta: 1.22, div: 0.003, desc: '卷赢全球的出海先锋，月度销量榜一举一动牵动股价' },
    { id: 'battery', cat: 'mfg', code: '300750', name: '天能锂王', sector: '动力电池', pe: 20, price: 138.0, vol: 0.135, beta: 1.18, div: 0.004, desc: '全球装机量霸主，固态电池研发进度备受瞩目' },
    { id: 'robot', cat: 'mfg', code: '002918', name: '智元机电', sector: '人形机器人', pe: 78, price: 54.0, vol: 0.215, beta: 1.50, div: 0.001, desc: '具身智能核心供应链，题材弹性极强、资金最爱抱团' },
    { id: 'lowalt', cat: 'mfg', code: '688520', name: '鲲鹏航空', sector: '低空经济', pe: 84, price: 37.5, vol: 0.205, beta: 1.38, div: 0.000, desc: 'eVTOL飞行汽车领跑者，适航证和空域政策决定翻倍与否' },
    { id: 'pharma', cat: 'consumer', code: '688235', name: '百济康泰', sector: '创新药', pe: 44, price: 76.0, vol: 0.165, beta: 0.95, div: 0.001, desc: '重磅抗癌新药出海授权，临床揭盲一念天堂一念地狱' },
    { id: 'poptoy', cat: 'consumer', code: '09992', name: '奇趣潮玩', sector: '潮玩出海', pe: 34, price: 42.0, vol: 0.16, beta: 1.05, div: 0.003, desc: 'Z世代盲盒爆款席卷欧美东南亚，IP热度即印钞速度' },
    { id: 'goldmine', cat: 'spec', code: '601899', name: '赤金铜矿', sector: '黄金有色', pe: 16, price: 16.8, vol: 0.12, beta: -0.15, div: 0.006, desc: '手握全球大型金铜矿，滞胀/地缘紧张时逆势大涨', antiCycle: true },
    { id: 'st', cat: 'spec', code: '000999', name: '*ST奇迹重组', sector: '妖股博弈', pe: 0, price: 12.5, vol: 0.30, beta: 0.65, div: 0.000, desc: '传闻科技巨头借壳，真重组三天翻倍，假传闻直接核按钮！' }
  ];

  // 股市/基金每日情报模板（每条都有真实概率与假消息反转逻辑）
  const MARKET_INTEL_TEMPLATES = [
    // 个股利好
    { targetType: 'stock', targetId: 'maotai', dir: 'bull', source: '渠道经销商调研', truthProb: 0.68, strength: 0.18,
      headline: '国酒茅龙飞天批价连涨三日，传闻年底上调出厂价12%',
      detail: '多位一级经销商反馈节前配额提前告罄，市场热议提价落地预期。' },
    { targetType: 'stock', targetId: 'maotai', dir: 'bear', source: '步行街/股吧小作文', truthProb: 0.45, strength: 0.16,
      headline: '网传消费税改革落地白酒渠道库存积压，黄牛暂停收货',
      detail: '匿名帖子晒出仓库囤货图引发恐慌，公司暂未发布官方澄清。' },
    { targetType: 'stock', targetId: 'chip', dir: 'bull', source: '海外产业链快报', truthProb: 0.62, strength: 0.28,
      headline: '华芯半导体先进制程良率突破关键节点，获大厂巨额流片订单',
      detail: '上游光刻设备厂商订单排至明年，资金盘前已蠢蠢欲动。' },
    { targetType: 'stock', targetId: 'chip', dir: 'bear', source: '外资投行晨报', truthProb: 0.56, strength: 0.24,
      headline: '外资下调华芯半导体评级，称成熟制程产能过剩价格战加剧',
      detail: '研报预测下季毛利率承压，引发部分机构调仓担忧。' },
    { targetType: 'stock', targetId: 'llm_ai', dir: 'bull', source: '科技媒体独家爆料', truthProb: 0.58, strength: 0.32,
      headline: '星辰大模型新一代多模态模型评测登顶全球第一，API调用量暴涨5倍',
      detail: '开发者社区刷屏实测视频，多家头部企业传正洽谈亿级算力合作。' },
    { targetType: 'stock', targetId: 'llm_ai', dir: 'bear', source: '匿名爆料贴', truthProb: 0.44, strength: 0.26,
      headline: '网传星辰大模型核心研发团队出走，高管大额减持套现',
      detail: '社交平台流传内部截屏，真假难辨但情绪已快速发酵。' },
    { targetType: 'stock', targetId: 'optical', dir: 'bull', source: '券商电话会纪要', truthProb: 0.66, strength: 0.27,
      headline: '北美云巨头紧急加单1.6T光模块，旭光通信拿下超半数份额',
      detail: '纪要显示公司产线24小时满负荷运转，单季净利有望翻番。' },
    { targetType: 'stock', targetId: 'optical', dir: 'bear', source: '产业链小道消息', truthProb: 0.48, strength: 0.23,
      headline: '传海外客户削减AI资本开支，光模块砍单30%？',
      detail: '盘中突发“砍单小作文”致板块剧烈震荡，业内人士众说纷纭。' },
    { targetType: 'stock', targetId: 'ev', dir: 'bull', source: '乘联会周度快报', truthProb: 0.72, strength: 0.22,
      headline: '新能车王新款智驾爆单：上市48小时大定突破12万辆！',
      detail: '全国门店排队试驾至凌晨，海外欧洲工厂也提前投产。' },
    { targetType: 'stock', targetId: 'ev', dir: 'bear', source: '车圈自媒体爆料', truthProb: 0.46, strength: 0.20,
      headline: '网传新能车王海外关税暴涨+主力车型暗降3万清库存',
      detail: '自媒体称单车利润大幅缩水，多空双方在评论区激烈互喷。' },
    { targetType: 'stock', targetId: 'battery', dir: 'bull', source: '行业峰会现场', truthProb: 0.65, strength: 0.23,
      headline: '天能锂王发布全固态电池装车时间表：续航突破1200公里！',
      detail: '现场演示10分钟快充技术，多家欧洲豪车品牌拟签长期供货协议。' },
    { targetType: 'stock', targetId: 'robot', dir: 'bull', source: '神秘游资群纪要', truthProb: 0.52, strength: 0.30,
      headline: '智元机电疑似切入全球头部人形机器人灵巧手一级供应链！',
      detail: '传闻已完成送样测试即将签署批量供货合同，题材热度拉满。' },
    { targetType: 'stock', targetId: 'robot', dir: 'bear', source: '机构风控预警', truthProb: 0.54, strength: 0.25,
      headline: '智元机电估值高达百倍遭交易所问询，大股东披露减持计划',
      detail: '提醒投资者警惕纯概念炒作，公司尚未产生机器人规模化收入。' },
    { targetType: 'stock', targetId: 'lowalt', dir: 'bull', source: '部委政策吹风', truthProb: 0.70, strength: 0.28,
      headline: '六大试点城市放开低空航线，鲲鹏航空载人飞行器获批适航证！',
      detail: '空中出租车商业化迈出关键一步，地方文旅签下百架意向单。' },
    { targetType: 'stock', targetId: 'pharma', dir: 'bull', source: '国际医学年会快讯', truthProb: 0.64, strength: 0.29,
      headline: '百济康泰重磅肿瘤新药三期临床大获成功，获欧美药企15亿美元授权！',
      detail: '临床生存率数据惊艳全场，出海首付款将大幅增厚当期利润。' },
    { targetType: 'stock', targetId: 'pharma', dir: 'bear', source: '医药圈小道消息', truthProb: 0.50, strength: 0.25,
      headline: '传百济康泰核心管线海外审批推迟，面临新一轮医保灵魂砍价',
      detail: '业内流传审批补件消息，短期情绪承压明显。' },
    { targetType: 'stock', targetId: 'poptoy', dir: 'bull', source: '海外商圈实拍', truthProb: 0.68, strength: 0.25,
      headline: '奇趣潮玩新IP在伦敦东京排起千米长队，二手溢价超5倍！',
      detail: '海外社媒播放量破十亿，单季海外营收同比飙升260%。' },
    { targetType: 'stock', targetId: 'tech', dir: 'bull', source: '版署/财报前瞻', truthProb: 0.72, strength: 0.20,
      headline: '企鹅互联重磅新游登顶畅销榜首，同时宣布千亿港元回购加码！',
      detail: '游戏与广告双引擎提速，南向资金连续多日大手笔净买入。' },
    { targetType: 'stock', targetId: 'bank', dir: 'bull', source: '央行货币政策例会', truthProb: 0.76, strength: 0.13,
      headline: '险资举牌高股息板块，红利大行宣布提高年度分红比例至35%！',
      detail: '低利率环境下长线资金疯狂扫货高息银行股。' },
    { targetType: 'stock', targetId: 'hydro', dir: 'bull', source: '气象水文公报', truthProb: 0.74, strength: 0.14,
      headline: '上游来水同比大增三成，长江水电发电量创历史新高！',
      detail: '丰水期叠加低财务费用，现金流预测全面上调。' },
    { targetType: 'stock', targetId: 'dairy', dir: 'bull', source: '消费复苏周报', truthProb: 0.66, strength: 0.16,
      headline: '原奶成本触底回升，牧源乳业高毛利功能奶销量暴涨！',
      detail: '渠道补库加速叠加分红预期，机构密集调研。' },
    { targetType: 'stock', targetId: 'goldmine', dir: 'bull', source: '大宗商品快讯', truthProb: 0.70, strength: 0.22,
      headline: '国际金价铜价齐创历史新高，赤金铜矿探明世界级新金矿！',
      detail: '各国央行持续增持黄金，资源品迎来超级戴维斯双击。' },
    { targetType: 'stock', targetId: 'goldmine', dir: 'bear', source: '期货夜盘传闻', truthProb: 0.48, strength: 0.18,
      headline: '美联储鹰派发言引发美元飙涨，金属期货夜盘闪崩跳水',
      detail: '市场担忧周期股高位获利盘集中兑现。' },
    { targetType: 'stock', targetId: 'st', dir: 'bull', source: '股吧神秘“内部人”', truthProb: 0.42, strength: 0.38,
      headline: '*ST奇迹重组突发停牌前异动：网传某AI独角兽借壳方案已定！',
      detail: '龙虎榜知名游资席位赫然在列，要么连板成妖，要么主力诱多出货！' },
    { targetType: 'stock', targetId: 'st', dir: 'bear', source: '财经自媒体预警', truthProb: 0.52, strength: 0.34,
      headline: '*ST奇迹重组被曝财务造假面临强制退市风险，散户连夜挂跌停逃命',
      detail: '公司尚未正式回应，但也可能是主力放假利空吓出带血筹码！' },
    // 基金与板块重磅情报（未满12岁也能直接玩基金验证！）
    { targetType: 'fund', targetId: 'ai_tech', dir: 'bull', source: '重磅产业政策', truthProb: 0.68, strength: 0.22,
      headline: '国家人工智能算力大基金落地，硬科技与AI主题基金迎巨量资金申购！',
      detail: '全市场AI产业链全线沸腾，机构高呼新一轮科技主升浪开启。' },
    { targetType: 'fund', targetId: 'gold_etf', dir: 'bull', source: '全球央行公报', truthProb: 0.72, strength: 0.16,
      headline: '全球地缘避险情绪升温，多国央行连续14个月大举扫货黄金！',
      detail: '黄金避险ETF场内成交额创年内新高，资金加速涌入避险资产。' },
    { targetType: 'fund', targetId: 'hs300', dir: 'bull', source: '金融高层吹风会', truthProb: 0.70, strength: 0.17,
      headline: '降准降息+平准基金护盘组合拳出炉，沪深300宽基ETF获百亿扫货！',
      detail: '市场信心明显提振，外资唱多中国核心资产声音再起。' },
    { targetType: 'fund', targetId: 'med_cons', dir: 'bull', source: '消费刺激方案', truthProb: 0.65, strength: 0.18,
      headline: '全国超千亿消费券发放叠加创新药利好，消费医疗板块集体反攻！',
      detail: '机构持仓处于五年低位，性价比凸显引发资金回补。' },
    { targetType: 'fund', targetId: 'nasdaq_qdii', dir: 'bear', source: '华尔街宏观速递', truthProb: 0.55, strength: 0.18,
      headline: '海外通胀数据超预期反弹，美债收益率飙升打压全球科技股估值',
      detail: '纳指QDII溢价率快速回落，短期面临获利回吐压力。' },
    { targetType: 'fund', targetId: 'nev_mfg', dir: 'bull', source: '出口海关数据', truthProb: 0.66, strength: 0.20,
      headline: '中国“新三样”出口额单季大增48%，新能源与高端制造基强势领涨！',
      detail: '储能与整车出海超预期，龙头盈利迎来反转拐点。' }
  ];

  // =========================================================================
  // 实体产业（18项，4大分类）
  // =========================================================================
  const ENTITY_CATEGORIES = [
    { id: 'all', label: '全部实体 (18)' },
    { id: 'food', label: '🍜 餐饮零售' },
    { id: 'service', label: '✂️ 生活服务' },
    { id: 'property', label: '🏨 文旅房产' },
    { id: 'industry', label: '⚡ 制造能源' }
  ];

  const ENTITY_CATALOG = [
    // 餐饮零售
    { id: 'bbq_stall', cat: 'food', name: '夜市炭火烧烤大排档', cost: 85000, qRev: 34000, qCost: 22500, desc: '门槛亲民、人间烟火气最旺，夏秋旺季流水极猛。' },
    { id: 'milk_tea', cat: 'food', name: '商圈连锁奶茶店', cost: 180000, qRev: 48000, qCost: 31000, desc: '年轻人高频消费，选址决定生死，回本较快。' },
    { id: 'snack_shop', cat: 'food', name: '社区量贩零食折扣店', cost: 220000, qRev: 64000, qCost: 44000, desc: '主打极致性价比与高频复购，经济下行期反而更火！' },
    { id: 'convenience', cat: 'food', name: '24小时社区便利店', cost: 280000, qRev: 68000, qCost: 45000, desc: '稳健刚需流水，受经济周期冲击小，抗跌性强。' },
    { id: 'hotpot', cat: 'food', name: '网红川味火锅/烘焙旗舰店', cost: 680000, qRev: 175000, qCost: 118000, desc: '翻台率拉满时日进斗金，需要口碑营销维持排队效应。' },
    // 生活服务
    { id: 'pet_clinic', cat: 'service', name: '社区宠物医院与洗护馆', cost: 360000, qRev: 94000, qCost: 61000, desc: '“毛孩子经济”毛利惊人，老客粘性极强且刚需。' },
    { id: 'billiards', cat: 'service', name: '24H智能自助台球/棋牌室', cost: 420000, qRev: 96000, qCost: 58000, desc: '无人值守人工成本极低，夜经济与年轻人社交圣地。' },
    { id: 'gym', cat: 'service', name: '精品铁馆健身房', cost: 480000, qRev: 115000, qCost: 78000, desc: '预售年卡现金流充沛，但怕同行卷价格战。' },
    { id: 'car_wash', cat: 'service', name: '新能源洗车贴膜连锁店', cost: 560000, qRev: 138000, qCost: 92000, desc: '伴随新能源车保有量暴涨，车衣贴膜利润可观。' },
    { id: 'dental', cat: 'service', name: '高端口腔/轻医美诊所', cost: 1850000, qRev: 420000, qCost: 275000, desc: '高客单、高毛利黄金赛道，口碑做起来妥妥印钞机。' },
    // 文旅房产
    { id: 'bnb', cat: 'property', name: '景区网红民宿集群', cost: 920000, qRev: 210000, qCost: 138000, desc: '旺季日进斗金，淡季考验精细化运营与口碑。' },
    { id: 'shop_rent', cat: 'property', name: '临街成熟旺铺（买断收租）', cost: 1100000, qRev: 38000, qCost: 4000, desc: '好地段稳收租金，省心躺赚还能吃长期资产增值。' },
    { id: 'esports_hotel', cat: 'property', name: '城市高端电竞主题酒店', cost: 1450000, qRev: 315000, qCost: 205000, desc: '顶配显卡+开黑房型，年轻人入住率常年超90%。' },
    { id: 'elder_care', cat: 'property', name: '生态康养康复护理院', cost: 2600000, qRev: 495000, qCost: 330000, desc: '银发经济百年风口，床位爆满、长期现金流极稳。' },
    // 制造能源
    { id: 'ev_charger', cat: 'industry', name: '新能源汽车液冷超充站', cost: 780000, qRev: 162000, qCost: 102000, desc: '占据商圈交通枢纽，24小时自动赚取充电服务费。' },
    { id: 'factory', cat: 'industry', name: '精密配件加工厂', cost: 1600000, qRev: 360000, qCost: 255000, desc: '实体制造基本盘，订单饱满时利润丰厚。' },
    { id: 'cold_chain', cat: 'industry', name: '冷链物流与智慧云仓基地', cost: 3200000, qRev: 640000, qCost: 430000, desc: '生鲜电商与医药冷链刚需基础设施，护城河极深。' },
    { id: 'solar_plant', cat: 'industry', name: '分布式光伏储能电站', cost: 4800000, qRev: 760000, qCost: 420000, desc: '并网发电稳吃二十年电费收益，妥妥绿色印钞资产！' }
  ];

  // =========================================================================
  // 创业公司（18条多元赛道，4大分类，支持草根16岁起航至科技IPO！）
  // =========================================================================
  const STARTUP_CATEGORIES = [
    { id: 'all', label: '全部赛道 (18)' },
    { id: 'grassroots', label: '🌱 草根轻创 (16岁+)' },
    { id: 'consumer', label: '🎬 消费文娱' },
    { id: 'internet', label: '🌐 互联出海' },
    { id: 'hardtech', label: '🚀 硬核科技' }
  ];

  const STARTUP_CATALOG = [
    // 草根轻创（16岁即可注册起步！）
    { id: 'stall', cat: 'grassroots', minAge: 16, name: '夜市网红小吃车', industry: '轻量餐饮', cost: 18000, minInt: 20, minEq: 25, baseProfit: 7800, growthCap: 450000, desc: '启动资金极低，烟火气创业第一步，全看手艺和选址。' },
    { id: 'freelance_studio', cat: 'grassroots', minAge: 16, name: '独立设计/全栈接单工作室', industry: '数字服务', cost: 35000, minInt: 42, minEq: 32, baseProfit: 13500, growthCap: 2800000, desc: '轻资产高毛利，接网站、APP与品牌设计单子快速攒桶金。' },
    { id: 'local_errand', cat: 'grassroots', minAge: 16, name: '同城陪诊与家政跑腿平台', industry: '本地生活', cost: 52000, minInt: 30, minEq: 45, baseProfit: 16500, growthCap: 6500000, desc: '切中老龄化与懒人经济痛点，复购率超高。' },
    { id: 'edu_camp', cat: 'grassroots', minAge: 18, name: '考研/考公/AI技能训练营', industry: '知识教育', cost: 85000, minInt: 52, minEq: 44, baseProfit: 24000, growthCap: 15000000, desc: '预收学费现金流极佳，口碑出圈后可做全国连锁。' },
    // 消费文娱
    { id: 'mcn', cat: 'consumer', minAge: 16, name: '自媒体/直播带货MCN', industry: '内容流量', cost: 65000, minInt: 35, minEq: 50, baseProfit: 18500, growthCap: 12000000, desc: '靠魅力与网感出圈，一条爆款起飞，流量迭代极快。' },
    { id: 'indie_game', cat: 'consumer', minAge: 18, name: '独立精品游戏研发工作室', industry: '互动娱乐', cost: 140000, minInt: 58, minEq: 35, baseProfit: 12000, growthCap: 45000000, desc: '做出一款Steam爆款单机或小游戏，利润直接起飞上天！' },
    { id: 'bistro', cat: 'consumer', minAge: 18, name: '独立品牌咖啡/餐酒馆', industry: '新消费品牌', cost: 260000, minInt: 40, minEq: 48, baseProfit: 38000, growthCap: 28000000, desc: '做出口碑开放加盟连锁，体验从单店到品牌的跃迁。' },
    { id: 'ip_toys', cat: 'consumer', minAge: 18, name: '国潮IP盲盒与手办品牌', industry: '潮玩文创', cost: 380000, minInt: 46, minEq: 55, baseProfit: 52000, growthCap: 95000000, desc: '打造爆款原创IP席卷年轻人桌面，毛利率媲美奢侈品！' },
    { id: 'pet_brand', cat: 'consumer', minAge: 18, name: '新锐宠物食品与智能用品', industry: '宠物消费', cost: 550000, minInt: 48, minEq: 52, baseProfit: 68000, growthCap: 120000000, desc: '智能猫砂盆+烘焙粮双爆款，线上线下全渠道狂飙。' },
    // 互联出海
    { id: 'community_buy', cat: 'internet', minAge: 18, name: '垂直私域团购/二手交易平台', industry: '垂直电商', cost: 200000, minInt: 45, minEq: 50, baseProfit: 32000, growthCap: 35000000, desc: '切入细分垂直圈层（球鞋/露营/母婴），稳收交易佣金。' },
    { id: 'crossborder', cat: 'internet', minAge: 18, name: '跨境电商与DTC出海', industry: '外贸出海', cost: 420000, minInt: 52, minEq: 52, baseProfit: 64000, growthCap: 80000000, desc: '赚全球消费者的钱，供应链与爆品眼光是制胜核心。' },
    { id: 'b2b_saas', cat: 'internet', minAge: 18, name: '企业级SaaS协同软件', industry: '企业服务', cost: 520000, minInt: 64, minEq: 48, baseProfit: 18000, growthCap: 180000000, desc: '订阅制ARR像滚雪球一样复利增长，资本最爱高估值！' },
    { id: 'short_drama', cat: 'internet', minAge: 18, name: '海外短剧制作与发行公司', industry: '出海文娱', cost: 880000, minInt: 48, minEq: 62, baseProfit: 115000, growthCap: 160000000, desc: '用霸总爽剧收割海外欧美付费用户，单剧流水破千万！' },
    // 硬核科技
    { id: 'ai_saas', cat: 'hardtech', minAge: 18, name: 'AI大模型/智能体科技公司', industry: '人工智能', cost: 650000, minInt: 68, minEq: 45, baseProfit: -15000, growthCap: 550000000, desc: '前期烧钱研发，一旦跑通融资上桌，估值爆发直冲IPO上市！' },
    { id: 'biotech', cat: 'hardtech', minAge: 18, name: '生物医药/创新药实验室', industry: '前沿医药', cost: 1200000, minInt: 76, minEq: 40, baseProfit: -35000, growthCap: 900000000, desc: '高智力/科研线王牌赛道，专利突破即诞生超级独角兽。' },
    { id: 'humanoid_bot', cat: 'hardtech', minAge: 18, name: '具身智能人形机器人公司', industry: '机器人', cost: 1600000, minInt: 74, minEq: 52, baseProfit: -42000, growthCap: 1100000000, desc: '站上工业与家庭机器人的世纪浪潮，顶流VC抢着领投！' },
    { id: 'evtol_drone', cat: 'hardtech', minAge: 18, name: '低空经济飞行器研发商', industry: '低空航空', cost: 2200000, minInt: 72, minEq: 58, baseProfit: -48000, growthCap: 1300000000, desc: '造未来的空中出租车，拿证量产即开启万亿蓝海！' },
    { id: 'realestate_dev', cat: 'hardtech', minAge: 18, name: '商业文旅与产业园开发集团', industry: '重资产开发', cost: 3500000, minInt: 55, minEq: 70, baseProfit: 185000, growthCap: 1500000000, desc: '大开大合的高杠杆赛道，踩中经济周期身家过亿。' }
  ];

  // =========================================================================
  // 全年龄段非重复动态行动卡池（每阶段 12~18 张差异化行动卡 + 季节限定）
  // =========================================================================
  // 每个行动卡结构：{ id, slot('grow'|'social'|'wealth'|'health'|'wild'), seasons?(array), cond?(s)=>bool, title, tag, desc, preview, cost?, run(st, api) }
  const STAGE_TITLES = {
    infant: [
      '咿呀学语的萌芽季', '客厅爬行垫探险', '满屋奶香的成长日常', '对世界充满好奇的小脑袋', '父母镜头下的珍贵一季'
    ],
    kindergarten: [
      '童真无邪的幼儿园时光', '背着小书包的快乐四季', '滑梯与积木交织的童年', '小红花争夺战进行中', '放学后的亲子奇妙日'
    ],
    primary: [
      '红领巾飘扬的校园日常', '操场蝉鸣与课间十分钟', '三好学生与兴趣班的抉择', '童梦校园·悄悄拔节', '放学路过小卖部的快乐时光'
    ],
    middle: [
      '青春期拔节·少年心气', '课桌堆满真题与青春热血', '球场汗水与月考排名', '中考倒计时下的成长蜕变', '白衬衫与单车掠过的校园'
    ],
    high: [
      '青春热血与高考倒计时', '挑灯夜战·梦想照进现实', '黑板粉笔灰里的黄金十八岁', '汗水与期许交织的冲刺季', '每一分努力都算数'
    ],
    vocational: [
      '锤炼硬核手艺的实训季', '车间与社会实践双线并行', '靠真本事闯荡的青春岁月', '技能大赛与提前攒金之路'
    ],
    university: [
      '自由炽热的大学四季', '象牙塔里的无限可能', '图书馆、操场与深夜宿舍夜话', '青春没有标准答案', '为未来蓄力的黄金大学期'
    ],
    grad: [
      '实验室灯光与科研攀登', '论文、实习与学术进阶', '深耕专业壁垒的淬炼季', '科研与高薪出路的双向奔赴'
    ],
    work: [
      '人生当打之年·乘风破浪', '职场博弈与财富进阶', '城市霓虹下的奋斗四季', '事业、家庭与生活的平衡术', '时代浪潮里的抉择时刻'
    ],
    retired: [
      '从容慢享·退休乐活时光', '银发岁月·阅尽千帆皆风景', '公园早茶与夕阳漫步', '儿孙绕膝·悠然见南山', '健康长寿·奔赴百岁传奇'
    ]
  };

  const STAGE_CHOICE_POOLS = {
    infant: [
      { id: 'inf_book', slot: 'grow', title: '绘本早教与色彩卡片启蒙', tag: '智力打底', desc: '妈妈指着立体绘本讲故事，你的大脑神经元飞速连接。', preview: '智力+3 · 魅力+1', run: (st, a) => ({ text: '你奶声奶气准确指出了长颈鹿和星空，爸妈乐得合不拢嘴！', deltas: a.delta(st, { intellect: 3, charm: 1 }) }) },
      { id: 'inf_music', slot: 'grow', title: '听古典莫扎特 + 玩音乐敲琴', tag: '乐感萌芽', desc: '伴着旋律摇晃小脑袋，审美与专注力一起提升。', preview: '智力+2 · 魅力+3 · 心态+1', run: (st, a) => ({ text: '你随着节拍精准拍手，长辈都夸你有艺术细胞！', deltas: a.delta(st, { intellect: 2, charm: 3, mood: 1 }) }) },
      { id: 'inf_lego', slot: 'grow', title: '拼搭大颗粒软积木城堡', tag: '动手思维', desc: '反复拆装搭建，锻炼空间感与耐心。', preview: '智力+3 · 心态+2', run: (st, a) => ({ text: '居然自己搭出一座歪歪扭扭的小桥，赢得全家鼓掌！', deltas: a.delta(st, { intellect: 3, mood: 2 }) }) },
      { id: 'inf_sun', slot: 'health', title: '推婴儿车去公园晒太阳吸氧', tag: '强健体魄', desc: '补充维生素D多爬多翻身，抵抗力杠杠的。', preview: '健康+4 · 心态+2', run: (st, a) => ({ text: '你长得白白胖胖结实得很，换季一次也没感冒！', deltas: a.delta(st, { health: 4, mood: 2 }) }) },
      { id: 'inf_swim', slot: 'health', title: '去母婴馆体验婴儿抚触游泳', tag: '水里欢腾', desc: '戴着小泳圈扑腾水花，胃口大开睡得特别香。', preview: '健康+5 · 魅力+1', run: (st, a) => ({ text: '在水里踢腿踢得水花四溅，回家一口气喝光整瓶奶！', deltas: a.delta(st, { health: 5, charm: 1 }) }) },
      { id: 'inf_food', slot: 'health', title: '品尝精致营养辅食长身体', tag: '干饭宝宝', desc: '三文鱼泥、牛油果蛋羹不挑食，身高猛窜一截。', preview: '健康+4 · 心态+3', run: (st, a) => ({ text: '不挑食的干饭小能手，体检身高体重全超标准线！', deltas: a.delta(st, { health: 4, mood: 3 }) }) },
      { id: 'inf_social', slot: 'social', title: '和小区同龄宝宝在滑梯边社交', tag: '社交萌芽', desc: '大方分享小饼干不认生，练就天生讨喜性格。', preview: '情商+3 · 魅力+2 · 心态+2', run: (st, a) => ({ text: '你甜甜冲大家咯咯笑，收获了好几个童年小玩伴！', deltas: a.delta(st, { eq: 3, charm: 2, mood: 2 }) }) },
      { id: 'inf_elder', slot: 'social', title: '被爷爷奶奶抱去串门逗乐长辈', tag: '嘴甜讨喜', desc: '见人就笑、作揖拜年，把亲戚们的心都萌化了。', preview: '情商+3 · 现金+¥1,000+', run: (st, a) => { const g = a.round(a.rand(800, 1800) * (st.origin.key === 'tycoon' ? 3 : 1)); st.finance.cash += g; return { text: `长辈被你逗得笑开花，当场塞来 ${a.money(g)} 见面红包！`, deltas: a.delta(st, { eq: 3, mood: 2 }) }; } },
      { id: 'inf_photo', slot: 'wild', title: '拍一组萌翻朋友圈的亲子写真', tag: '颜值担当', desc: '镜头感十足，摄影师直呼可以当小童模！', preview: '魅力+4 · 心态+3', run: (st, a) => ({ text: '成片发朋友圈收获近百点赞，爸妈连夜洗出来挂满客厅！', deltas: a.delta(st, { charm: 4, mood: 3 }) }) },
      { id: 'inf_pet', slot: 'wild', title: '去萌宠乐园摸小羊羔和小橘猫', tag: '自然童趣', desc: '睁大眼睛感受大自然生灵，爱心与好奇心拉满。', preview: '心态+5 · 情商+2 · 健康+1', run: (st, a) => ({ text: '你轻轻给小羊喂胡萝卜，笑声清脆治愈了一整季！', deltas: a.delta(st, { mood: 5, eq: 2, health: 1 }) }) }
    ],

    kindergarten: [
      { id: 'kg_go', slot: 'grow', title: '报少儿围棋与逻辑桌游班', tag: '思维启蒙', desc: '学会吃子与布局思考，逻辑力悄悄甩开同龄娃。', preview: '智力+4 · 心态-1', run: (st, a) => ({ text: '你已经能和爷爷有来有回杀上半盘围棋，逻辑力飞涨！', deltas: a.delta(st, { intellect: 4, mood: -1 }) }) },
      { id: 'kg_eng', slot: 'grow', title: '外教绘本剧场学自然拼读', tag: '语感启蒙', desc: '边唱边演学英语儿歌，口语流利自信大方。', preview: '智力+3 · 魅力+2 · 情商+2', run: (st, a) => ({ text: '上台演英文童话剧毫不怯场，老师直夸语感绝佳！', deltas: a.delta(st, { intellect: 3, charm: 2, eq: 2 }) }) },
      { id: 'kg_sci', slot: 'grow', title: '周末泡自然博物馆/天文馆', tag: '科学好奇', desc: '对着恐龙骨架和火箭模型问十万个为什么。', preview: '智力+4 · 心态+3', run: (st, a) => ({ text: '你能一口气背出十几种恐龙和八大行星，成了班里小百科！', deltas: a.delta(st, { intellect: 4, mood: 3 }) }) },
      { id: 'kg_lego', slot: 'grow', title: '挑战千片乐高机械小车拼装', tag: '空间工程', desc: '锻炼手指精细动作和几何空间想象力。', preview: '智力+4 · 健康+1', run: (st, a) => ({ text: '独立拼出一台能跑的齿轮消防车，成就感爆棚！', deltas: a.delta(st, { intellect: 4, health: 1 }) }) },
      { id: 'kg_art', slot: 'social', title: '练钢琴/水彩画冲击汇演C位', tag: '艺术气质', desc: '登台表演拿小红花，培养出众台风与审美。', preview: '魅力+4 · 情商+2 · 心态+1', run: (st, a) => ({ text: '幼儿园汇演你在C位落落大方演出，赢得满堂喝彩！', deltas: a.delta(st, { charm: 4, eq: 2, mood: 1 }) }) },
      { id: 'kg_leader', slot: 'social', title: '主动当班里值日生“小小班长”', tag: '萌娃领袖', desc: '帮老师发点心、维持排队秩序，天生自带号召力。', preview: '情商+4 · 魅力+2 · 心态+2', run: (st, a) => ({ text: '小朋友们都服你管，老师连着三周给你贴了五朵小红花！', deltas: a.delta(st, { eq: 4, charm: 2, mood: 2 }) }) },
      { id: 'kg_sport', slot: 'health', title: '少儿足球/轮滑/平衡车撒欢', tag: '运动健将', desc: '在操场上挥汗如雨，平衡感与爆发力飞涨。', preview: '健康+5 · 心态+3', run: (st, a) => ({ text: '你成了幼儿园跑得最快的风火轮少年，吃饭香睡觉甜！', deltas: a.delta(st, { health: 5, mood: 3 }) }) },
      { id: 'kg_swim', slot: 'health', seasons: [2, 3], title: '暑期学蛙泳+吃冰镇西瓜', tag: '夏日限定', desc: '学会一项保命技能，肺活量和体格蹭蹭涨！', preview: '健康+5 · 心态+4', run: (st, a) => ({ text: '不到两周就甩掉浮板游完整条泳道，痛快喝着酸梅汤！', deltas: a.delta(st, { health: 5, mood: 4 }) }) },
      { id: 'kg_spring', slot: 'health', seasons: [1], title: '春游植物园放风筝野餐', tag: '春日限定', desc: '在草坪上追逐纸鸢，拥抱最鲜活的春天。', preview: '健康+4 · 心态+5 · 魅力+1', run: (st, a) => ({ text: '风筝飞得全班最高，和小伙伴分着吃草莓三明治开心极了！', deltas: a.delta(st, { health: 4, mood: 5, charm: 1 }) }) },
      { id: 'kg_lucky', slot: 'wealth', seasons: [4, 1], title: '过年拜年守卫压岁钱大作战', tag: '财商启蒙', desc: '机智说服爸妈不“代为保管”，把红包稳稳存进小猪罐！', preview: '现金+¥1,500+ · 情商+3', run: (st, a) => { const g = a.round(a.rand(1200, 2800) * (st.origin.key === 'tycoon' ? 4 : (st.origin.key === 'merchant' ? 2 : 1))); st.finance.cash += g; return { text: `你嘴甜又精明，成功保住了 ${a.money(g)} 压岁钱私房基金！`, deltas: a.delta(st, { eq: 3, mood: 3 }) }; } },
      { id: 'kg_chore', slot: 'wealth', title: '帮家里做家务赚“劳动币”', tag: '勤劳小财迷', desc: '擦桌子、叠袜子、浇花按件计酬，从小明白赚钱不易。', preview: '现金+¥1,000+ · 情商+2 · 健康+1', run: (st, a) => { const g = a.round(a.rand(900, 2000) * (st.origin.key === 'tycoon' ? 2.5 : 1)); st.finance.cash += g; return { text: `认真完成一个季度家务打卡，爸妈兑现了 ${a.money(g)} 奖励金！`, deltas: a.delta(st, { eq: 2, health: 1, mood: 2 }) }; } },
      { id: 'kg_camp', slot: 'wild', title: '参加周末森林自然探索营', tag: '勇气磨炼', desc: '认昆虫、搭帐篷、看萤火虫，胆量和见识一起涨。', preview: '健康+3 · 智力+2 · 心态+4', run: (st, a) => ({ text: '第一次离开爸妈睡帐篷毫不哭闹，被评为“森林小勇士”！', deltas: a.delta(st, { health: 3, intellect: 2, mood: 4 }) }) }
    ],

    primary: [
      { id: 'pri_olympiad', slot: 'grow', title: '死磕奥数思维与趣味逻辑题', tag: '学霸蓄力', desc: '攻克鸡兔同笼和行程问题，数理思维早早拉开代差。', preview: '智力+5 · 升学底蕴↑ · 心态-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); return { text: '期末数学喜提满分附加题全对，全班投来崇拜目光！', deltas: a.delta(st, { intellect: 5, mood: -2 }) }; } },
      { id: 'pri_read', slot: 'grow', title: '泡书店通读《三体》/历史绘本', tag: '格局大开', desc: '广泛涉猎科普、科幻与历史，谈吐和作文甩开同龄人。', preview: '智力+4 · 魅力+2 · 心态+3', run: (st, a) => ({ text: '你的作文被语文老师当作全年级范文朗读，眼界宽广不少！', deltas: a.delta(st, { intellect: 4, charm: 2, mood: 3 }) }) },
      { id: 'pri_code', slot: 'grow', title: '参加少儿编程与机器人拼装赛', tag: '未来极客', desc: '写代码控制小车巡线避障，科技天赋提前点亮！', preview: '智力+5 · 情商+1 · 概率拿奖', run: (st, a) => { const win = Math.random() < 0.4; if (win) st.finance.cash += 2000; return { text: win ? '校级机器人比赛夺冠！拿回奖杯和 ¥2,000 科技奖学金！' : '亲手编出能躲避障碍的小车，成就感满满！', deltas: a.delta(st, { intellect: 5, eq: 1, mood: win ? 5 : 2 }) }; } },
      { id: 'pri_callig', slot: 'grow', title: '练硬笔书法 + 英语演讲打卡', tag: '文雅底蕴', desc: '字迹工整卷面加分，上台演讲也丝毫不怵。', preview: '智力+3 · 魅力+3 · 心态+1', run: (st, a) => ({ text: '一笔清秀好字在全校书法展获奖，老师频频点赞！', deltas: a.delta(st, { intellect: 3, charm: 3, mood: 1 }) }) },
      { id: 'pri_captain', slot: 'social', title: '竞选少先队大队长/班长', tag: '校园风云', desc: '准备演讲稿拉选票，组织班会和秋游活动练就领导力。', preview: '情商+5 · 魅力+3 · 心态+2', run: (st, a) => ({ text: '戴上三道杠威风凛凛，老师器重、同学信服！', deltas: a.delta(st, { eq: 5, charm: 3, mood: 2 }) }) },
      { id: 'pri_band', slot: 'social', title: '加入校管乐团/舞蹈社登台演出', tag: '舞台之星', desc: '结识一群文艺伙伴，气质和自信心肉眼可见提升。', preview: '魅力+5 · 情商+3 · 心态+3', run: (st, a) => ({ text: '校庆汇演聚光灯打在你身上，收获雷鸣般的掌声！', deltas: a.delta(st, { charm: 5, eq: 3, mood: 3 }) }) },
      { id: 'pri_pingpong', slot: 'health', title: '加入校乒乓球/足球队天天拉练', tag: '体格拔尖', desc: '放学夕阳下挥拍冲刺，远视储备和体能双丰收！', preview: '健康+5 · 情商+2 · 心态+3', run: (st, a) => ({ text: '代表学校打区级小学生联赛拿了前三，身体壮实不生病！', deltas: a.delta(st, { health: 5, eq: 2, mood: 3 }) }) },
      { id: 'pri_summer', slot: 'health', seasons: [2, 3], title: '暑假去外婆家抓知了、学游泳', tag: '暑假神仙', desc: '彻底逃离作业堆，在田野和泳池里疯玩一个夏天！', preview: '健康+5 · 心态+7', run: (st, a) => ({ text: '晒成健康小麦色，这辈子最怀念的暑假莫过于此！', deltas: a.delta(st, { health: 5, mood: 7 }) }) },
      { id: 'pri_game', slot: 'health', title: '约死党在家联机打游戏+看动漫', tag: '快乐减压', desc: '周末疯狂通关神作，聊聊动漫剧情烦恼全消。', preview: '心态+7 · 情商+2 · 健康-1', run: (st, a) => ({ text: '两人并肩打通终极Boss欢呼雀跃，开心得飞起！', deltas: a.delta(st, { mood: 7, eq: 2, health: -1 }) }) },
      { id: 'pri_cards', slot: 'wealth', title: '在校园跳蚤市场倒腾球星卡/文具', tag: '小商奇才', desc: '低收高出懂供需，小小年纪就展露商业嗅觉！', preview: '现金+¥1.8k~4.2k · 情商+3', run: (st, a) => { const g = a.round(a.rand(1800, 4200) * (st.origin.key === 'tycoon' ? 2.5 : 1)); st.finance.cash += g; return { text: `靠稀有卡置换和自制手账贴纸净赚 ${a.money(g)}，妥妥班级小富豪！`, deltas: a.delta(st, { eq: 3, mood: 3 }) }; } },
      { id: 'pri_hongbao', slot: 'wealth', seasons: [4, 1], title: '春节串门背唐诗收压岁钱买基金', tag: '新年暴富', desc: '背两首古诗换亲戚厚红包，直接存进基金账户滚雪球！', preview: '现金+¥2.5k~6k · 智力+1 · 情商+2', run: (st, a) => { const g = a.round(a.rand(2400, 5800) * (st.origin.key === 'tycoon' ? 3 : (st.origin.key === 'merchant' ? 1.8 : 1))); st.finance.cash += g; return { text: `今年压岁钱大丰收落袋 ${a.money(g)}！去「基金股票」页滚雪球吧！`, deltas: a.delta(st, { intellect: 1, eq: 2, mood: 4 }) }; } },
      { id: 'pri_shop', slot: 'wealth', title: '周末帮家里/亲戚看店算账赚零花', tag: '实战财商', desc: '招呼客人、盘点找零，算术和嘴皮子都练溜了。', preview: '现金+¥1.5k~3.5k · 情商+3 · 智力+1', run: (st, a) => { const g = a.round(a.rand(1500, 3500)); st.finance.cash += g; return { text: `嘴甜算账又快，亲戚痛快发了 ${a.money(g)} 辛苦费！`, deltas: a.delta(st, { eq: 3, intellect: 1, mood: 2 }) }; } },
      { id: 'pri_trip', slot: 'wild', title: '随爸妈去外地研学旅行长见识', tag: '行万里路', desc: '登长城、逛故宫或看大海，把课本里的风景踩在脚下。', preview: '心态+5 · 智力+2 · 魅力+2', run: (st, a) => ({ text: '拍了一堆酷炫打卡照，开学写游记直接拿到全班最高分！', deltas: a.delta(st, { mood: 5, intellect: 2, charm: 2 }) }) }
    ],

    middle: [
      { id: 'mid_math', slot: 'grow', title: '死磕几何辅助线与物理力学压轴', tag: '理科封神', desc: '把历年中考压轴题拆透，打通数理任督二脉！', preview: '智力+5 · 中考底蕴↑ · 心态-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 6, 0, 100); return { text: '月考数理双双杀进年级前五，老师点名表扬思路清奇！', deltas: a.delta(st, { intellect: 5, mood: -2, health: -1 }) }; } },
      { id: 'mid_eng', slot: 'grow', title: '看美剧啃原著拉爆英语语感', tag: '外语大神', desc: '听说读写全面碾压，完形填空像母语一样丝滑。', preview: '智力+4 · 魅力+2 · 心态+1', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 4, 0, 100); return { text: '英语听力满分+口语大赛金奖，外教直呼惊艳！', deltas: a.delta(st, { intellect: 4, charm: 2, mood: 1 }) }; } },
      { id: 'mid_oi', slot: 'grow', title: '备战信息学奥赛 (CSP-J/S)', tag: '竞赛黑马', desc: '钻研算法与数据结构，拿奖可为重点高中铺路！', preview: '智力+6 · 概率获奖金 · 健康-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); const win = Math.random() < 0.35 + st.stats.intellect / 260; if (win) st.finance.cash += 3500; return { text: win ? '斩获省一等奖！拿回 ¥3,500 奖金，省重点高中已发来体验营邀请！' : '刷完两百道算法题，逻辑深度暴涨！', deltas: a.delta(st, { intellect: 6, health: -2, mood: win ? 6 : 0 }) }; } },
      { id: 'mid_lib', slot: 'grow', title: '周末约学霸同桌泡市图书馆自习', tag: '互相监督', desc: '既刷完一套五三真题，又在午饭奶茶里收获懵懂心动。', preview: '智力+4 · 情商+2 · 心态+3', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 4, 0, 100); return { text: '静谧书香里两人一起解出难题，相视一笑动力爆棚！', deltas: a.delta(st, { intellect: 4, eq: 2, mood: 3 }) }; } },
      { id: 'mid_bball', slot: 'health', title: '放学霸占水泥球场打半场到天黑', tag: '热血少年', desc: '练出一手丝滑急停跳投，身高猛窜、场边欢呼不断！', preview: '健康+5 · 魅力+3 · 心态+4', run: (st, a) => ({ text: '迎着晚霞投进绝杀球，和兄弟们撞胸庆祝爽翻了！', deltas: a.delta(st, { health: 5, charm: 3, mood: 4 }) }) },
      { id: 'mid_bike', slot: 'health', title: '周末环湖骑行+规律引体向上', tag: '体考满分', desc: '提前把体育中考长跑和体能拉满，颜值身材也在线！', preview: '健康+6 · 魅力+2 · 心态+3', run: (st, a) => ({ text: '千米长跑轻松跑进3分半，脱衣有型穿衣显瘦！', deltas: a.delta(st, { health: 6, charm: 2, mood: 3 }) }) },
      { id: 'mid_chill', slot: 'health', title: '窝在空调房看硬核科幻+追番听歌', tag: '劳逸结合', desc: '偶尔放空大脑不内耗，满血迎接下一轮考试。', preview: '心态+7 · 健康+2 · 智力+1', run: (st, a) => ({ text: '听着耳机里的周杰伦补完两部神剧，精神能量直接满格！', deltas: a.delta(st, { mood: 7, health: 2, intellect: 1 }) }) },
      { id: 'mid_debate', slot: 'social', title: '代表班级打校辩论赛/主持校晚会', tag: '口才炸裂', desc: '舌战群儒全场掌声雷动，成了年级响当当的风云人物。', preview: '情商+5 · 魅力+4 · 智力+2', run: (st, a) => ({ text: '结辩陈词燃爆礼堂，喜提“最佳辩手”，粉丝团瞬间壮大！', deltas: a.delta(st, { eq: 5, charm: 4, intellect: 2 }) }) },
      { id: 'mid_guitar', slot: 'social', title: '练木吉他/街舞在艺术节惊艳全场', tag: '青春高光', desc: '台上一首民谣弹唱直接唱进全校同学心坎里！', preview: '魅力+6 · 心态+4 · 情商+2', run: (st, a) => ({ text: '演出视频在校园群传疯了，连隔壁班班花都来夸你帅/飒！', deltas: a.delta(st, { charm: 6, mood: 4, eq: 2 }) }) },
      { id: 'mid_diy', slot: 'wealth', title: '帮同学装机修手机/倒腾数码外设', tag: '极客生财', desc: '懂硬件会装系统，既挣零花钱又成了全年级“技术大神”。', preview: '现金+¥2.2k~5.5k · 智力+2 · 情商+2', run: (st, a) => { const g = a.round(a.rand(2200, 5500)); st.finance.cash += g; return { text: `靠装机清灰和淘二手外设净赚 ${a.money(g)}，口碑传遍全校！`, deltas: a.delta(st, { intellect: 2, eq: 2, mood: 3 }) }; } },
      { id: 'mid_novel', slot: 'wealth', title: '课余写网文/剪辑视频投稿变现', tag: '早慧创收', desc: '脑洞大开码字剪视频，人生第一笔稿费流量费到账！', preview: '现金+¥2k~6k · 魅力+2 · 心态+3', run: (st, a) => { const g = a.round(a.rand(2000, 6200)); st.finance.cash += g; return { text: `一条动漫混剪爆了30万播放，平台激励金到账 ${a.money(g)}！`, deltas: a.delta(st, { charm: 2, mood: 3 }) }; } },
      { id: 'mid_market', slot: 'wealth', title: '用压岁钱实盘学看基金与股市研报', tag: '少年股神', desc: '12岁起已可在「基金股票」页练手！每天看盘验证财经消息。', preview: '智力+2 · 现金+¥2k · 投资经验↑', run: (st, a) => { st.finance.cash += 2000; return { text: '你把市盈率、资产负债表和小作文套路摸了个透，还拿到了爸妈给的 ¥2,000 实践本金！', deltas: a.delta(st, { intellect: 2, eq: 2, mood: 3 }) }; } }
    ],

    high: [
      { id: 'hi_hengshui', slot: 'grow', title: '开启冲刺模式·刷透十年高考真题', tag: '极致卷王', desc: '红黑双色错题本厚如字典，向着985/清北全速狂飙！', preview: '智力+5 · 高考底气↑ · 健康-2 · 心态-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 7, 0, 100); return { text: '联考一举杀入全市前列，成绩单贴上红榜全家振奋！', deltas: a.delta(st, { intellect: 5, health: -2, mood: -2 }) }; } },
      { id: 'hi_mentor', slot: 'grow', title: '盯紧名师一对一攻克偏科短板', tag: '精准提分', desc: '把最头疼的解析几何/英语作文逐个击破，总分暴涨！', preview: '智力+5 · 心态+1 · 学习力↑', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); return { text: '短板瞬间变长板，下一次模考直接提了35分！', deltas: a.delta(st, { intellect: 5, mood: 1 }) }; } },
      { id: 'hi_comp', slot: 'grow', title: '冲击五大学科竞赛/科技创新奖', tag: '硬核降维', desc: '博一把省级以上大奖，不仅涨智力还能收获清北强基青睐！', preview: '智力+5 · 概率拿大奖 · 魅力+2', run: (st, a) => { const win = Math.random() < 0.35 + st.stats.intellect / 240; if (win) { st.education.studyEffort = a.clamp(st.education.studyEffort + 8, 0, 100); st.finance.cash += 5000; } return { text: win ? '爆冷摘得省级一等奖！收获 ¥5,000 奖金与名校强基绿卡！' : '虽差一步进省队，但竞赛思维让你降维打击高考压轴题！', deltas: a.delta(st, { intellect: win ? 6 : 4, charm: 2, mood: win ? 6 : 1 }) }; } },
      { id: 'hi_voc_lab', slot: 'grow', cond: (s) => s.education.schoolTier === 'vocational', title: '泡在实训车间苦练数控/汽修绝活', tag: '工匠之魂', desc: '冲刺全国职业技能大赛，未毕业就被头部企业疯抢！', preview: '智力+4 · 情商+3 · 现金+¥4,000', run: (st, a) => { st.finance.cash += 4000; return { text: '实操作品精度全校第一，拿回技能大赛 ¥4,000 奖金！', deltas: a.delta(st, { intellect: 4, eq: 3, mood: 4 }) }; } },
      { id: 'hi_run', slot: 'health', title: '操场夜跑三公里 + 规律早睡养精蓄锐', tag: '稳健长跑', desc: '高考是马拉松不是百米冲刺，体格稳住才能考场超常发挥！', preview: '健康+5 · 心态+4 · 智力+2', run: (st, a) => ({ text: '吹着操场晚风跑完三公里，回教室做题思路清晰得像开了挂！', deltas: a.delta(st, { health: 5, mood: 4, intellect: 2 }) }) },
      { id: 'hi_music', slot: 'health', title: '周末约好友吃顿火锅看场IMAX大片', tag: '青春回血', desc: '暂时忘掉倒计时牌，把紧绷的神经彻底松一松。', preview: '心态+8 · 情商+2 · 健康+2', run: (st, a) => ({ text: '笑到捧腹的周末夜晚，回来刷题的效率反而高了一大截！', deltas: a.delta(st, { mood: 8, eq: 2, health: 2 }) }) },
      { id: 'hi_singer', slot: 'social', title: '参加校十佳歌手/篮球联赛燃爆全场', tag: '青春传奇', desc: '不负十八岁热血！成为年级回忆里最闪亮的主角。', preview: '魅力+5 · 情商+4 · 心态+5', run: (st, a) => ({ text: '全场挥舞手机闪光灯为你合唱，这瞬间够回忆一辈子！', deltas: a.delta(st, { charm: 5, eq: 4, mood: 5 }) }) },
      { id: 'hi_studygrp', slot: 'social', title: '组建四人“冲名校互助自习团”', tag: '并肩作战', desc: '互相抽背单词讲难题，成绩、友谊和情商一起暴涨！', preview: '智力+3 · 情商+4 · 心态+3', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 4, 0, 100); return { text: '四人互相卷互相兜底，模拟考全员杀进年级前五十！', deltas: a.delta(st, { intellect: 3, eq: 4, mood: 3 }) }; } },
      { id: 'hi_vlog', slot: 'wealth', title: '做“学霸笔记/数码评测”自媒体接单', tag: '早慧变现', desc: '记录学习干货或剪辑教程，提前攒下大学启动资金！', preview: '现金+¥3k~6.5k · 魅力+2 · 情商+2', run: (st, a) => { const g = a.round(a.rand(3000, 6500)); st.finance.cash += g; return { text: `账号涨粉破万，接了条文具和耳机推广实打实赚到 ${a.money(g)}！`, deltas: a.delta(st, { charm: 2, eq: 2, mood: 3 }) }; } },
      { id: 'hi_parttime', slot: 'wealth', seasons: [2, 3, 4], title: '寒暑假打工/兼职家教赚第一桶金', tag: '社会初体验', desc: '去奶茶店当暑期工或给小学生补课，独立挣钱真香！', preview: '现金+¥4.5k~8.5k · 情商+4 · 健康-1', run: (st, a) => { const g = a.round(a.rand(4500, 8500) * st.city.salaryMult); st.finance.cash += g; return { text: `挥汗打工一季到手 ${a.money(g)}，给爸妈买礼物还剩一大笔本金！`, deltas: a.delta(st, { eq: 4, health: -1, mood: 4 }) }; } },
      { id: 'hi_dream', slot: 'wild', title: '周末去心仪名校校园逛一圈找动力', tag: '心怀山海', desc: '在百年校门和图书馆前立下誓言，眼里燃起熊熊斗志！', preview: '心态+6 · 智力+3 · 学习力↑', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); return { text: '摸着名校石碑拍了张背影照设成壁纸，回到书桌浑身是劲！', deltas: a.delta(st, { mood: 6, intellect: 3 }) }; } },
      { id: 'hi_stock', slot: 'wealth', title: '研究股市基本面与模拟/实战小仓练手', tag: '财商进阶', desc: '16岁前就能通过家长账户实战炒股！学会识破小作文套路。', preview: '智力+2 · 情商+2 · 现金+¥2.5k', run: (st, a) => { st.finance.cash += 2500; return { text: '研读完三本经典投资书外加实盘复盘，家里奖励了 ¥2,500 试水金！', deltas: a.delta(st, { intellect: 2, eq: 2, mood: 3 }) }; } }
    ],

    university: [
      { id: 'uni_gpa', slot: 'grow', title: '图书馆占座卷绩点 · 冲击国奖/保研', tag: '学神冲锋', desc: '稳坐专业前三，争夺 ¥8,000~2.5万 高额奖学金！', preview: '智力+5 · 概率拿国奖 · 健康-2', run: (st, a) => { const win = Math.random() < 0.38 + st.stats.intellect / 250; const prize = win ? (st.stage === 'phd' ? 25000 : (st.stage === 'grad' ? 15000 : 8000)) : 0; if (prize) st.finance.cash += prize; return { text: prize ? `实力炸裂！高绩点/顶刊成果斩获国家奖学金 ${a.money(prize)}！` : '泡满一整季图书馆，专业功底厚积薄发！', deltas: a.delta(st, { intellect: 5, mood: prize ? 6 : -1, health: -2 }) }; } },
      { id: 'uni_intern', slot: 'wealth', title: '拿下头部大厂/投行/院所带薪实习', tag: '履历镀金', desc: '既拿可观实习薪资，又提前锁定秋招转正加分项！', preview: '现金+¥1.2万~2.8万 · 情商+4 · 智力+2', run: (st, a) => { const pay = a.round(a.rand(11000, 24000) * st.city.salaryMult * (st.stage === 'university' ? 0.95 : 1.38)); st.finance.cash += pay; return { text: `在核心团队独当一面实习满季，实发补贴 ${a.money(pay)}，Leader强烈建议留用！`, deltas: a.delta(st, { eq: 4, intellect: 2, health: -1, mood: 3 }) }; } },
      { id: 'uni_contest', slot: 'grow', title: '组队杀入“挑战杯”/数学建模国赛', tag: '履历王炸', desc: '三天三夜通宵写代码做PPT，获奖直接保研加分拿奖金！', preview: '智力+5 · 情商+3 · 概率奖金¥1万 · 健康-3', run: (st, a) => { const win = Math.random() < 0.42 + st.stats.intellect / 260; if (win) st.finance.cash += 10000; return { text: win ? '全国一等奖到手！瓜分 ¥1万 奖金，简历直接多了一行黄金履历！' : '虽拿省二但结识了超强神仙队友，实战能力大涨！', deltas: a.delta(st, { intellect: 5, eq: 3, health: -3, mood: win ? 6 : 2 }) }; } },
      { id: 'uni_cert', slot: 'grow', title: '备考硬核证书（CPA/法考/雅思8.0）', tag: '护城河↑', desc: '趁大学时间充裕啃下高含金量证书，毕业起薪高一档！', preview: '智力+5 · 情商+1 · 心态-1', run: (st, a) => ({ text: '顺利高分过线拿到重量级资格证，室友直呼卷不过你！', deltas: a.delta(st, { intellect: 5, eq: 1, mood: 2 }) }) },
      { id: 'uni_lab', slot: 'grow', title: '跟导师做横向科研项目赚劳务分红', tag: '产学双收', desc: '既发论文攒科研背景，导师还给发丰厚课题津贴！', preview: '智力+4 · 现金+¥8k~2万 · 情商+2', run: (st, a) => { const pay = a.round(a.rand(8000, 20000) * (st.stage === 'university' ? 0.85 : 1.35)); st.finance.cash += pay; return { text: `项目顺利结题验收，导师开心给你发了 ${a.money(pay)} 科研劳务费！`, deltas: a.delta(st, { intellect: 4, eq: 2, mood: 3 }) }; } },
      { id: 'uni_love', slot: 'social', title: '活跃社团/校园联谊邂逅青春心动', tag: '校园浪漫', desc: '颜值穿搭在线、谈吐风趣，顺手刷新一批优质校园异性！', preview: '魅力+5 · 情商+4 · 心态+4 · 刷新缘分', run: (st, a) => { if (st.romance.status === 'single') st.romance.candidates = a.genCand(st, 'mixed'); return { text: '联谊晚会上你光彩照人，快去「伴侣」页看看新结识的心动对象吧！', deltas: a.delta(st, { charm: 5, eq: 4, mood: 4 }) }; } },
      { id: 'uni_alumni', slot: 'social', title: '参加名企宣讲会与校友圈层茶话会', tag: '结识贵人', desc: '主动递简历加微信，提前打通一线行业大佬人脉！', preview: '情商+5 · 魅力+2 · 智力+2', run: (st, a) => ({ text: '和几位行业资深师兄师姐相谈甚欢，收获一堆内部求职干货！', deltas: a.delta(st, { eq: 5, charm: 2, intellect: 2, mood: 3 }) }) },
      { id: 'uni_gym', slot: 'health', title: '泡健身房塑形+规律晨跑戒熬夜', tag: '颜值蜕变', desc: '彻底告别青涩土气，练出好身材和满满精气神！', preview: '健康+6 · 魅力+5 · 心态+4', run: (st, a) => ({ text: '坚持打卡一季体脂率大降、穿搭品味飙升，走在校园回头率爆表！', deltas: a.delta(st, { health: 6, charm: 5, mood: 4 }) }) },
      { id: 'uni_travel', slot: 'health', seasons: [2, 3, 1], title: '和室友组团特种兵穷游川西/江南', tag: '青春在路上', desc: '坐绿皮硬卧看雪山日出，花小钱收获无价青春记忆！', preview: '花¥2,500 · 心态+9 · 健康+3 · 魅力+2', cost: 2500, run: (st, a) => { st.finance.cash -= 2500; return { text: '在雪山脚下喊出毕业愿望，发的朋友圈九宫格全校狂赞！', deltas: a.delta(st, { mood: 9, health: 3, charm: 2 }) }; } },
      { id: 'uni_side', slot: 'wealth', title: '宿舍接开发/设计/文案高薪私活', tag: '宿舍搞钱', desc: '用专业本事接商业单子，在校就实现奶茶自由甚至买基金！', preview: '现金+¥8k~2.6万 · 智力+2 · 情商+2', run: (st, a) => { const g = a.round(a.rand(8000, 26000) * (0.7 + st.stats.intellect / 150)); st.finance.cash += g; return { text: `口碑炸裂单子排到下个月，净落袋 ${a.money(g)}！`, deltas: a.delta(st, { intellect: 2, eq: 2, mood: 4 }) }; } },
      { id: 'uni_tutor', slot: 'wealth', title: '做清北/名校一对一高价家教辅导', tag: '知识变现', desc: '时薪拉满的黄金兼职，还顺带结识了富裕家长圈层。', preview: '现金+¥9k~2万 · 情商+3 · 魅力+1', run: (st, a) => { const g = a.round(a.rand(9000, 20000) * (0.8 + st.education.degreeRank * 0.08)); st.finance.cash += g; return { text: `学生提分30分家长大喜，额外发红包合计进账 ${a.money(g)}！`, deltas: a.delta(st, { eq: 3, charm: 1, mood: 3 }) }; } },
      { id: 'uni_dorm', slot: 'wild', title: '宿舍夜谈吃串+全员开黑通宵聚会', tag: '死党万岁', desc: '铁打的寝室流水的考试，一顿烧烤吹牛皮解千愁。', preview: '心态+8 · 情商+3 · 健康-1', run: (st, a) => ({ text: '聊到凌晨三点聊人生聊理想，这帮室友成了你一辈子的铁瓷！', deltas: a.delta(st, { mood: 8, eq: 3, health: -1 }) }) }
    ],

    work: [
      { id: 'wk_sprint', slot: 'grow', cond: (s) => s.career.hasJob && s.career.trackId !== 'freelance', title: '主动扛核心KPI项目 · 冲刺升职加薪', tag: '职场冲锋', desc: '带队啃下最硬的骨头，大幅拉高绩效冲击晋升与奖金！', preview: '绩效↑ · 概率晋升涨薪 · 健康-3', run: (st, a) => a.workSprint(st, st.career.trackId) },
      { id: 'wk_boss', slot: 'grow', cond: (s) => s.finance.ventures.length > 0 || s.career.trackId === 'freelance', title: '亲自跑大客户抓产品 · 拉爆公司估值', tag: '老板冲锋', desc: '老板亲自下场谈标杆订单，直接推高估值和现金流！', preview: '估值+12%~24% · 现金+¥1.8万~5.5万 · 健康-2', run: (st, a) => a.ventureSprint(st) },
      { id: 'wk_hunter', slot: 'grow', cond: (s) => s.career.hasJob && s.career.trackId !== 'freelance', title: '密会顶级猎头 · 面试摸底搏高薪跳槽', tag: '涨薪跳槽', desc: '货比三家摸清市场身价，谈成直接涨薪15%~28%！', preview: '高概率涨薪14%~28% · 情商+2', run: (st, a) => { const b = a.hasTalent(st, 'golden_tongue') ? 0.14 : 0; if (Math.random() < 0.40 + (st.stats.intellect + st.stats.eq) / 360 + b) { st.career.quarterlySalary = a.round(st.career.quarterlySalary * a.rand(1.14, 1.28)); return { tag: '职场晋升', text: `猎头力荐谈薪大捷！跳槽后季薪暴涨至 ${a.money(st.career.quarterlySalary)}！`, deltas: a.delta(st, { mood: 7, eq: 3 }) }; } return { text: '面了两家大厂摸清了行情，顺带拿回一份竞品Offer给老板施压！', deltas: a.delta(st, { eq: 3, intellect: 1 }) }; } },
      { id: 'wk_team', slot: 'grow', cond: (s) => s.career.hasJob, title: '在单位带新人扩充班底 · 深耕话语权', tag: '管理进阶', desc: '不只埋头拉车，更学会抬头看路带团队，提升情商与稳固度。', preview: '情商+4 · 绩效+10 · 魅力+2', run: (st, a) => { st.career.performance = a.clamp(st.career.performance + 10, 0, 100); return { text: '你培养的骨干屡立战功，大领导赞赏你极具高管潜质！', deltas: a.delta(st, { eq: 4, charm: 2, mood: 3 }) }; } },
      { id: 'wk_study', slot: 'grow', title: '业余进修AI前沿/行业高阶证照', tag: '认知升级', desc: '拒绝被时代淘汰！武装最新工具让工作效率翻倍。', preview: '智力+4 · 情商+2 · 外快+¥8k+', run: (st, a) => { const side = a.round(a.rand(7000, 22000)); st.finance.cash += side; return { text: `掌握AI工作流后不仅本职游刃有余，还接了个内训赚到 ${a.money(side)}！`, deltas: a.delta(st, { intellect: 4, eq: 2, mood: 3 }) }; } },
      { id: 'wk_side', slot: 'wealth', title: '打造个人IP专栏 / 承接高客单顾问私活', tag: '副业暴击', desc: '多条腿走路心里不慌，利用下班时间把专业经验变现！', preview: '现金+¥1万~3.8万 · 魅力+3 · 健康-1', run: (st, a) => { const g = a.round(a.rand(10000, 36000) * (0.75 + (st.stats.intellect + st.stats.eq) / 180)); st.finance.cash += g; return { text: `深度文章爆火引来多家企业约咨询，净落袋 ${a.money(g)}！`, deltas: a.delta(st, { charm: 3, eq: 2, health: -1, mood: 4 }) }; } },
      { id: 'wk_invest', slot: 'wealth', title: '深度复盘财报与股市情报 · 捕捉波段', tag: '投资赋能', desc: '系统研究产业链与盘面逻辑，顺手抓住一波精准套利！', preview: '智力+3 · 现金+¥1.2万~3.5万', run: (st, a) => { const g = a.round(a.rand(12000, 35000) * (0.7 + st.stats.intellect / 160)); st.finance.cash += g; st.finance.realizedInvestProfit += g; return { text: `提前识破市场假消息反向操作，短线波段轻松落袋 ${a.money(g)}！`, deltas: a.delta(st, { intellect: 3, mood: 4 }) }; } },
      { id: 'wk_scout', slot: 'wealth', title: '周末实地调研本地楼市与商铺行情', tag: '商业嗅觉', desc: '跑盘看地段聊中介，顺带促成一笔资源撮合赚茶水费！', preview: '现金+¥1.5万 · 情商+4 · 智力+2', run: (st, a) => { st.finance.cash += 15000; return { text: '摸透了周边学区和商铺底价，顺手牵线还赚了 ¥1.5万 信息费！', deltas: a.delta(st, { eq: 4, intellect: 2, mood: 3 }) }; } },
      { id: 'wk_family', slot: 'social', cond: (s) => Boolean(s.romance.partner || s.children.length > 0), title: '准点下班·高质量陪伴伴侣与家人', tag: '家庭港湾', desc: '下厨做大餐+周末亲子露营，感情值、亲子关系与心态齐涨！', preview: '心态+6 · 健康+3 · 伴侣/亲子+8', run: (st, a) => { if (st.romance.partner) st.romance.partner.affection = a.clamp(st.romance.partner.affection + 8, 0, 100); for (const c of st.children) { c.bond = a.clamp(c.bond + 8, 0, 100); c.happiness = a.clamp(c.happiness + 5, 0, 100); } if (st.parents.fatherAlive || st.parents.motherAlive) st.parents.relation = a.clamp(st.parents.relation + 5, 0, 100); return { text: '推掉无意义的酒局回到温暖小家，笑声驱散了所有职场疲惫。', deltas: a.delta(st, { mood: 6, health: 3 }) }; } },
      { id: 'wk_mingle', slot: 'social', cond: (s) => !s.romance.partner, title: '参加优质青年沙龙/高端相亲局', tag: '脱单贵人', desc: '扩大交友圈认识高颜值优质异性，刷新相亲候选池！', preview: '情商+4 · 魅力+4 · 心态+4 · 刷新缘分', run: (st, a) => { st.romance.candidates = a.genCand(st, 'mixed'); return { text: '酒会与桌游局谈笑风生，新添了多位优质单身好友，快去「伴侣」页看看！', deltas: a.delta(st, { eq: 4, charm: 4, mood: 4 }) }; } },
      { id: 'wk_summit', slot: 'social', title: '出席行业高峰论坛 · 结交大佬与投资人', tag: '顶级人脉', desc: '和头部创始人、机构合伙人交换名片，为创业和升职铺路！', preview: '情商+5 · 魅力+3 · 智力+2', run: (st, a) => ({ text: '圆桌发言金句频出，多位大佬主动邀约下次喝茶聊合作！', deltas: a.delta(st, { eq: 5, charm: 3, intellect: 2, mood: 3 }) }) },
      { id: 'wk_parents', slot: 'social', cond: (s) => s.parents.fatherAlive || s.parents.motherAlive, title: '休假带父母做全面体检 + 吃顿团圆大餐', tag: '百善孝先', desc: '陪伴是最长情的告白，二老健康与家庭幸福度大增！', preview: '花¥4,000 · 父母健康+8 · 心态+7', cost: 4000, run: (st, a) => { st.finance.cash -= 4000; st.parents.health = a.clamp(st.parents.health + 8, 0, 100); st.parents.relation = a.clamp(st.parents.relation + 9, 0, 100); return { text: '父母看着体检正常报告喜笑颜开，拉着你的手直夸懂事贴心！', deltas: a.delta(st, { mood: 7, eq: 2 }) }; } },
      { id: 'wk_gym', slot: 'health', title: '拒绝内耗 · 规律撸铁跑步 + 早睡养生', tag: '健康回满', desc: '下班关掉工作群，把透支的体格和精力稳稳拉回来！', preview: '健康+7 · 心态+5 · 魅力+2', run: (st, a) => ({ text: '坚持运动早睡一整季，体检全绿、精气神重回二十岁！', deltas: a.delta(st, { health: 7, mood: 5, charm: 2 }) }) },
      { id: 'wk_vacation', slot: 'health', title: '请年假自驾去云南/新疆看草原雪山', tag: '彻底充能', desc: '世界那么大，给灵魂放个假，心态直接满血复活！', preview: '花¥6,000 · 心态+10 · 健康+5 · 魅力+2', cost: 6000, run: (st, a) => { st.finance.cash -= 6000; if (st.romance.partner) st.romance.partner.affection = a.clamp(st.romance.partner.affection + 6, 0, 100); return { text: '在雪山湖畔发呆看云，所有的焦虑和KPI都被高原的风吹散了！', deltas: a.delta(st, { mood: 10, health: 5, charm: 2 }) }; } },
      { id: 'wk_sport_soc', slot: 'wild', title: '组羽毛球/高尔夫/飞盘周末社交局', tag: '体格人脉双收', desc: '挥汗如雨间谈成业务交到真朋友，健康情商一箭双雕！', preview: '健康+4 · 情商+4 · 魅力+2 · 心态+4', run: (st, a) => ({ text: '球场上默契配合，散场撸串竟顺手敲定了一笔跨界合作！', deltas: a.delta(st, { health: 4, eq: 4, charm: 2, mood: 4 }) }) },
      { id: 'wk_charity', slot: 'wild', title: '参与助学公益与社区志愿活动', tag: '积善成德', desc: '向山区孩子捐书支教，内心澄明充盈、口碑倍增！', preview: '花¥2,000 · 心态+9 · 魅力+4 · 情商+3', cost: 2000, run: (st, a) => { st.finance.cash -= 2000; return { text: '收到孩子们歪歪扭扭的手写感谢信，那一刻觉得人生无比滚烫！', deltas: a.delta(st, { mood: 9, charm: 4, eq: 3 }) }; } }
    ],

    retired: [
      { id: 'ret_taichi', slot: 'health', title: '晨练太极八段锦 + 中医食疗养生', tag: '百岁秘籍', desc: '作息规律饮食清淡，把健康值稳稳守住冲击百岁人瑞！', preview: '花¥1,500 · 健康+6 · 心态+4', cost: 1500, run: (st, a) => { st.finance.cash -= 1500; return { text: '医生看着你的体检指标竖起大拇指：“比不少年轻人还硬朗！”', deltas: a.delta(st, { health: 6, mood: 4 }) }; } },
      { id: 'ret_swim', slot: 'health', title: '恒温泳池慢游 + 定期三甲精细保养', tag: '康养延寿', desc: '舍得在健康上花钱，体力和关节灵活得让人羡慕！', preview: '花¥4,500 · 健康+8 · 心态+4', cost: 4500, run: (st, a) => { st.finance.cash -= 4500; return { text: '腰不酸腿不疼，上五楼一口气都不带喘！', deltas: a.delta(st, { health: 8, mood: 4 }) }; } },
      { id: 'ret_bird', slot: 'health', seasons: [4, 1, 2], title: '开启候鸟旅居：冬赴三亚 / 夏去大理', tag: '潇洒夕阳', desc: '躲开酷暑严寒，在山水暖阳里把年轻没玩够的全补回来！', preview: '花¥9,000 · 心态+9 · 健康+4 · 魅力+2', cost: 9000, run: (st, a) => { st.finance.cash -= 9000; if (st.romance.partner) st.romance.partner.affection = a.clamp(st.romance.partner.affection + 6, 0, 100); return { text: '每天看海散步吃鲜果，朋友圈旅居大片获赞破百！', deltas: a.delta(st, { mood: 9, health: 4, charm: 2 }) }; } },
      { id: 'ret_garden', slot: 'health', title: '阳台种兰花养锦鲤 / 郊区租块小菜园', tag: '田园慢活', desc: '晒太阳松土摘自家种的小番茄，慢生活格外治愈。', preview: '健康+4 · 心态+7', run: (st, a) => ({ text: '提着满篮纯天然有机果蔬送给儿孙邻居，满心欢喜！', deltas: a.delta(st, { health: 4, mood: 7 }) }) },
      { id: 'ret_uni', slot: 'grow', title: '报老年大学学摄影、书法与萨克斯', tag: '活到老学到老', desc: '保持大脑活跃不衰老，还交了一帮志同道合的老顽童！', preview: '智力+4 · 魅力+3 · 心态+5', run: (st, a) => ({ text: '你的风光摄影拿下全市老年展金奖，成了老年大学明星学员！', deltas: a.delta(st, { intellect: 4, charm: 3, mood: 5 }) }) },
      { id: 'ret_memoir', slot: 'grow', title: '整理半生老照片 · 撰写《人间百年回忆录》', tag: '人生沉淀', desc: '把跌宕起伏的一生写给子孙看，思维愈发通透清明。', preview: '智力+4 · 心态+6 · 亲子亲密+5', run: (st, a) => { for (const c of st.children) c.bond = a.clamp(c.bond + 5, 0, 100); return { text: '儿孙围坐灯下读你的青春故事，直呼比电影还精彩！', deltas: a.delta(st, { intellect: 4, mood: 6 }) }; } },
      { id: 'ret_advisor', slot: 'wealth', title: '老当益壮 · 受邀做行业资深荣誉顾问', tag: '发挥余热', desc: '凭几十年深厚阅历指点后辈，喝杯茶就把咨询费赚了！', preview: '现金+¥1.5万~4万 · 智力+3 · 健康-1', run: (st, a) => { const fee = a.round(a.rand(15000, 38000) * (0.7 + st.stats.intellect / 140)); st.finance.cash += fee; return { text: `几句点拨帮企业避开千万大坑，对方恭敬奉上 ${a.money(fee)} 顾问费！`, deltas: a.delta(st, { intellect: 3, mood: 5, health: -1 }) }; } },
      { id: 'ret_div', slot: 'wealth', title: '喝普洱看盘 · 打理高息红利与家族资产', tag: '老辣投资家', desc: '岁月沉淀出的定力让你在股市进退自如，稳吃分红价差！', preview: '现金+¥1.2万~3.2万 · 智力+2 · 心态+3', run: (st, a) => { const g = a.round(a.rand(12000, 32000)); st.finance.cash += g; st.finance.realizedInvestProfit += g; return { text: `趁市场恐慌低吸高股息蓝筹，一季稳稳落袋 ${a.money(g)}！`, deltas: a.delta(st, { intellect: 2, mood: 3 }) }; } },
      { id: 'ret_grand', slot: 'social', cond: (s) => s.children.some(c => c.hasGrandchild), title: '含饴弄孙 · 接送孙辈讲传奇故事', tag: '三代同堂', desc: '小家伙天天缠着要听你年轻时闯江湖的事迹，满屋欢声笑语！', preview: '心态+8 · 家庭亲密+8 · 健康+2', run: (st, a) => { for (const c of st.children) c.bond = a.clamp(c.bond + 8, 0, 100); return { text: '小孙辈搂着脖子说长大要像你一样厉害，心里暖得快化了！', deltas: a.delta(st, { mood: 8, health: 2, eq: 2 }) }; } },
      { id: 'ret_tea', slot: 'social', title: '约老伙计喝早茶、下象棋、侃天下大事', tag: '夕阳老友', desc: '棋盘上楚河汉界杀得难解难分，笑谈半生风云不孤单。', preview: '心态+6 · 情商+3 · 智力+2', run: (st, a) => ({ text: '一记弃马抢攻绝杀老王，大伙儿笑得前仰后合！', deltas: a.delta(st, { mood: 6, eq: 3, intellect: 2 }) }) },
      { id: 'ret_reunion', slot: 'social', title: '组织半世纪老同学聚会重温芳华', tag: '岁月如歌', desc: '当年同桌都已两鬓斑白，举杯共话青春热泪盈眶！', preview: '心态+8 · 情商+3 · 魅力+2', run: (st, a) => ({ text: '昔日老友纷纷赞你保养得最好、活得最通透潇洒！', deltas: a.delta(st, { mood: 8, eq: 3, charm: 2 }) }) },
      { id: 'ret_romance', slot: 'social', cond: (s) => Boolean(s.romance.partner), title: '牵老伴的手重游蜜月地 · 补拍金婚大片', tag: '执子之手', desc: '白头偕老是世间最顶级的浪漫，幸福感爆棚！', preview: '花¥5,000 · 伴侣感情+10 · 心态+10', cost: 5000, run: (st, a) => { st.finance.cash -= 5000; st.romance.partner.affection = a.clamp(st.romance.partner.affection + 10, 0, 100); return { text: '夕阳下两道相依的背影美成画卷，老伴眼眶湿润紧紧握住你的手。', deltas: a.delta(st, { mood: 10, health: 3 }) }; } },
      { id: 'ret_cook', slot: 'wild', title: '下厨办一桌拿手私房家宴聚齐亲友', tag: '人间烟火', desc: '满满一桌红烧肉清蒸鱼，全家举杯祝你福如东海！', preview: '花¥2,000 · 心态+7 · 亲子亲密+6', cost: 2000, run: (st, a) => { st.finance.cash -= 2000; for (const c of st.children) c.bond = a.clamp(c.bond + 6, 0, 100); return { text: '满屋饭香与欢声笑语，这一刻比亿万家产还珍贵！', deltas: a.delta(st, { mood: 7, health: 2 }) }; } }
    ]
  };

  // =========================================================================
  // 5. v3.0 日常消费与休闲生活（11大类 31项，深度联动体重/颜值/体能/感情/奇遇）
  // =========================================================================
  const DAILY_CATEGORIES = [
    { id: 'all', label: '全部休闲' },
    { id: 'fitness', label: '🏋️ 健身' },
    { id: 'outdoor', label: '🏕️ 户外' },
    { id: 'cooking', label: '🍳 煮饭' },
    { id: 'movie', label: '🎬 电影' },
    { id: 'travel', label: '✈️ 旅游' },
    { id: 'fishing', label: '🎣 钓鱼' },
    { id: 'gaming', label: '🎮 游戏' },
    { id: 'study', label: '📚 看书学习' },
    { id: 'shopping', label: '🛍️ 购物' },
    { id: 'party', label: '🎤 娱乐' },
    { id: 'park', label: '🎡 游乐场' }
  ];

  const DAILY_ACTIVITIES = [
    // ========== 0-2岁 婴幼儿专属（父母陪伴，免费/低耗） ==========
    { id: 'baby_sun', cat: 'outdoor', icon: '☀️', name: '推车公园晒太阳 + 看花鸟', price: 0, energy: 1, minAge: 0, maxAge: 3,
      desc: '爸妈推着婴儿车在林荫道散步，晒太阳补钙、认识五彩世界。',
      thought: '自然感知与安全感启蒙',
      fx: { health: 3, mood: 3, fit: 2, parentRel: 3 } },
    { id: 'baby_book', cat: 'study', icon: '🧸', name: '听睡前绘本 + 抓握彩色积木', price: 0, energy: 1, minAge: 0, maxAge: 4,
      desc: '在爸妈温柔的声音里咿呀学语，锻炼手眼协调与语言敏感期。',
      thought: '语言与好奇心萌芽',
      fx: { intellect: 3, mood: 2, eq: 1, parentRel: 3 } },
    { id: 'baby_swim', cat: 'fitness', icon: '🛁', name: '亲子早教爬行操 / 婴儿抚触游泳', price: 0, energy: 2, minAge: 0, maxAge: 3,
      desc: '专业早教中心活动筋骨（父母买单），小身板结实少生病！',
      thought: '身体协调与探索勇气',
      fx: { health: 5, fit: 6, mood: 4, looks: 1, parentRel: 4 } },

    // ========== 3-5岁 幼儿园阶段 ==========
    { id: 'kid_draw', cat: 'study', icon: '🎨', name: '彩笔涂鸦 + 拼乐高城堡', price: 40, energy: 1, minAge: 3, maxAge: 8,
      desc: '天马行空画出心中的宇宙，专注力和空间想象力悄悄拔高。',
      thought: '审美想象与专注力启蒙',
      fx: { intellect: 3, mood: 4, charm: 1 } },
    { id: 'kid_park', cat: 'park', icon: '🎠', name: '去小区滑梯 / 公园旋转木马', price: 50, energy: 1, minAge: 3, maxAge: 9,
      desc: '和同龄小朋友排排坐玩滑梯，学会分享玩具、迈出社交第一步。',
      thought: '规则意识与同伴分享',
      fx: { mood: 6, eq: 3, fit: 3, health: 2 } },
    { id: 'kid_bike', cat: 'fitness', icon: '🚲', name: '公园练平衡车 / 亲子放风筝', price: 80, energy: 2, minAge: 3, maxAge: 10,
      desc: '迎着春风奔跑大笑，平衡感与肺活量双双提升！',
      thought: '不怕摔倒的韧劲',
      fx: { health: 4, fit: 6, mood: 5, parentRel: 4 } },

    // ========== 6-17岁 校园与少年阶段 ==========
    { id: 'juv_chore', cat: 'cooking', icon: '🧹', name: '帮爸妈做家务 / 整理房间赚零花钱', price: 0, cashGain: 220, energy: 1, minAge: 6, maxAge: 17,
      desc: '洗碗拖地帮买菜，爸妈欣慰发奖励，顺便练出独立生活能力！',
      thought: '劳动换报酬与家庭责任感',
      fx: { eq: 2, mood: 3, parentRel: 5, fit: 2 } },
    { id: 'juv_read', cat: 'study', icon: '📖', name: '安静泡书店 / 读经典名著与科普', price: 80, energy: 1, minAge: 5,
      desc: '腹有诗书气自华！零压力稳稳涨智力、拓格局，平复浮躁心态。',
      thought: '深度阅读与独立思考',
      fx: { intellect: 4, mood: 3, charm: 1, studyEffort: 3 }, special: 'study' },
    { id: 'fit_run', cat: 'fitness', icon: '🏃', name: '公园慢跑 + 居家跳绳', price: 0, energy: 1, minAge: 6,
      desc: '零成本最稳自律！坚持有氧燃脂，甩掉赘肉，气色明显变好。',
      thought: '长期主义与自律习惯',
      fx: { health: 3, mood: 2, fit: 6, looks: 1, weightSmart: -0.9 } },
    { id: 'mov_normal', cat: 'movie', icon: '🎬', name: '看场口碑院线大片 + 爆米花', price: 110, energy: 1, minAge: 6,
      desc: '在黑暗影厅里沉浸两小时，暂时忘记作业、KPI和房贷。',
      thought: '共情故事与情绪松弛',
      fx: { mood: 5, eq: 1, weightDelta: 0.3, partnerAff: 4, childBond: 4 }, special: 'movie' },
    { id: 'game_rank', cat: 'gaming', icon: '🎮', name: '约死党排位开黑 + 放松上分', price: 60, energy: 1, minAge: 8,
      desc: '连胜爽翻天、连跪气笑！极度解压，但久坐配快乐水容易发福哦~',
      thought: '团队配合与即时解压',
      fx: { mood: 7, eq: 1, health: -1, looks: -1, fit: -3, weightDelta: 0.8 }, special: 'gaming' },
    { id: 'out_bike', cat: 'outdoor', icon: '🚴', name: '城市绿道骑行 30 公里', price: 120, energy: 1, minAge: 8,
      desc: '迎着晚风在滨江骑行，暴汗减脂又治愈精神内耗。',
      thought: '在风里清空杂念',
      fx: { health: 4, mood: 5, fit: 7, looks: 1, weightSmart: -0.8 } },
    { id: 'cook_fit', cat: 'cooking', icon: '🥗', name: '自制低卡减脂轻食餐', price: 180, energy: 1, minAge: 10,
      desc: '鸡胸肉牛油果配杂粮饭，精准控重不挨饿，皮肤透亮少冒痘！',
      thought: '健康饮食与身体掌控感',
      fx: { health: 4, mood: 2, looks: 2, fit: 3, weightDelta: -1.2 }, special: 'cooking' },
    { id: 'cook_home', cat: 'cooking', icon: '🍳', name: '钻研硬菜 · 做一桌拿手私房菜', price: 320, energy: 1, minAge: 10,
      desc: '红烧肉清蒸鱼热气腾腾！厨艺越高越省钱，家人伴侣吃了直夸赞！',
      thought: '烟火气与照顾家人的温暖',
      fx: { health: 3, mood: 5, eq: 2, weightDelta: 0.4, partnerAff: 7, childBond: 6, parentRel: 6 }, special: 'cooking' },
    { id: 'fish_wild', cat: 'fishing', icon: '🎣', name: '水库野河台钓（修心局）', price: 160, energy: 1, minAge: 12,
      desc: '守着浮漂放空一下午！可能喜提「空军」笑料，也可能拉上大青鱼卖钱！',
      thought: '戒骄戒躁的定力修行',
      fx: { mood: 5, health: 2, fit: 2, weightDelta: -0.2 }, special: 'fishing_wild' },
    { id: 'game_aaa', cat: 'gaming', icon: '🕹️', name: '入手年度 3A 殿堂大作沉浸通关', price: 398, energy: 1, minAge: 12,
      desc: '电影级剧情与宏大世界观，审美与脑洞双双拉满，周末极致享受！',
      thought: '叙事审美与想象力拓展',
      fx: { mood: 9, intellect: 2, weightDelta: 0.5 }, special: 'gaming' },
    { id: 'shop_cloth', cat: 'shopping', icon: '👕', name: '换季潮流穿搭 + 清爽发型改造', price: 1200, energy: 1, minAge: 12,
      desc: '人靠衣装！从头到脚清爽改造，照镜子自信爆棚，回头率立竿见影！',
      thought: '自我形象管理与自信提升',
      fx: { looks: 4, charm: 4, mood: 5, style: 6 }, special: 'shopping' },
    { id: 'fit_gym', cat: 'fitness', icon: '🏋️', name: '铁馆撸铁塑形（季卡打卡）', price: 680, energy: 2, minAge: 14,
      desc: '力量训练雕琢肩背线条！偏胖高效减脂、偏瘦扎实增肌，颜值气质大涨。',
      thought: '延迟满足与意志锤炼',
      fx: { health: 5, charm: 2, mood: 3, fit: 11, looks: 2, weightSmart: 'sculpt' } },
    { id: 'ent_ktv', cat: 'party', icon: '🎤', name: '周末 KTV 飙歌 / 剧本杀桌游局', price: 380, energy: 2, minAge: 14,
      desc: '在欢声笑语里快速破冰扩列，情商魅力一起涨！',
      thought: '人际破冰与表达自信',
      fx: { mood: 7, eq: 4, charm: 2, weightDelta: 0.4 }, special: 'party' },
    { id: 'juv_parttime', cat: 'study', icon: '💼', name: '周末家教 / 整理资料赚外快', price: 0, cashGain: 1500, energy: 2, minAge: 16,
      desc: '靠自己的知识与技能接单变现，提前摸清社会赚钱逻辑！',
      thought: '商业认知与财务独立意识',
      fx: { eq: 3, intellect: 2, mood: 2 } },
    { id: 'edu_course', cat: 'study', icon: '🎓', name: '报名硬核技能 / 商业金融进阶课', price: 2400, energy: 2, minAge: 15,
      desc: '系统进修AI、财务或口才谈判，直接提升学习底蕴、职场绩效与投资认知！',
      thought: '跨学科视野与认知升级',
      fx: { intellect: 6, eq: 3, mood: 1, studyEffort: 6 }, special: 'study_pro' },
    { id: 'park_local', cat: 'park', icon: '🎢', name: '本地欢乐谷过山车大摆锤狂欢', price: 360, energy: 2, minAge: 6,
      desc: '在百米高空尖叫把烦恼全甩飞！暴走两万步还悄悄瘦了一圈！',
      thought: '释放压力与勇气体验',
      fx: { mood: 9, health: 2, fit: 3, weightDelta: -0.5, partnerAff: 6, childBond: 8 }, special: 'park' },
    { id: 'trv_near', cat: 'travel', icon: '🚄', name: '高铁周边古镇周末短途游', price: 1200, energy: 2, minAge: 6,
      desc: '说走就走换个城市吃美食逛老街，花小钱大回血！',
      thought: '换个环境看世界',
      fx: { mood: 8, health: 2, eq: 2, looks: 1, partnerAff: 6, childBond: 6 }, special: 'travel' },
    { id: 'out_camp', cat: 'outdoor', icon: '⛺', name: '山野精致露营 + 徒步吸氧', price: 980, energy: 2, minAge: 6,
      desc: '逃离城市在星空下围炉煮茶，带家人伴侣一起去幸福感翻倍！',
      thought: '亲近自然与生活松弛感',
      fx: { health: 4, mood: 7, eq: 2, fit: 5, looks: 1, weightDelta: -0.5, partnerAff: 6, childBond: 6 } },
    { id: 'ent_spa', cat: 'party', icon: '♨️', name: '高端温泉汗蒸 + 泰式精油 SPA', price: 980, energy: 2, minAge: 16,
      desc: '打工人续命天堂！按完通体舒畅，疲惫清零、健康气色双重回血！',
      thought: '善待身体与能量重启',
      fx: { health: 6, mood: 8, looks: 2, weightDelta: -0.2 }, special: 'party' },
    { id: 'fit_pt', cat: 'fitness', icon: '💪', name: '明星私教 + 普拉提体态精修', price: 3200, energy: 2, minAge: 16,
      desc: '1对1定制饮食与体态矫正，告别圆肩驼背，快速练出好身材！',
      thought: '科学自律与优雅仪态',
      fx: { health: 7, charm: 4, mood: 4, fit: 16, looks: 4, style: 2, weightSmart: 'sculpt_pro' } },
    { id: 'shop_skin', cat: 'shopping', icon: '✨', name: '专业皮肤管理 / 抗衰保养', price: 6800, energy: 2, minAge: 18,
      desc: '告别暗沉黑眼圈与法令纹！高强度加班族和中年冻龄利器！',
      thought: '精致生活与状态投资',
      fx: { looks: 7, charm: 5, mood: 5, style: 10 }, special: 'shopping' },
    { id: 'trv_china', cat: 'travel', icon: '✈️', name: '国内名山大川 / 海岛深度游', price: 6800, energy: 3, minAge: 10,
      desc: '云南风花雪月、新疆伊犁或三亚看海，眼界心胸全面打开！',
      thought: '行万里路开阔心胸',
      fx: { mood: 12, health: 4, charm: 3, eq: 3, looks: 2, weightDelta: -0.4, partnerAff: 10, childBond: 9 }, special: 'travel' },
    { id: 'out_climb', cat: 'outdoor', icon: '🏔️', name: '高原徒步 / 雪山户外探险', price: 4800, energy: 3, minAge: 16,
      desc: '挑战自我极限！体能和意志大幅跃升，拍出百万点赞日照金山大片！',
      thought: '敬畏自然与突破极限',
      fx: { health: 6, mood: 10, charm: 3, fit: 14, looks: 2, weightDelta: -1.6 } },
    { id: 'fish_sea', cat: 'fishing', icon: '🚤', name: '包艇出海路亚深海海钓', price: 3600, energy: 3, minAge: 18,
      desc: '乘风破浪搏击大海！运气好钓获石斑/金枪鱼直接卖钱！',
      thought: '乘风破浪的冒险格局',
      fx: { mood: 9, health: 4, charm: 3, eq: 2, fit: 6, weightDelta: -0.6 }, special: 'fishing_sea' },
    { id: 'trv_world', cat: 'travel', icon: '🌍', name: '出境头等舱环球主题之旅', price: 32000, energy: 3, minAge: 18,
      desc: '极光冰岛、阿尔卑斯或南极邮轮！高光人生体验，计入「环游世界」成就！',
      thought: '跨文化视野与人生巅峰体验',
      fx: { mood: 18, health: 4, charm: 6, eq: 5, intellect: 3, looks: 3, partnerAff: 14, childBond: 12 }, special: 'travel_world' }
  ];

  // =========================================================================
  // 6. v3.0 幸运彩票站（刮刮乐 + 双色球头奖梦 + 体育焦点竞猜）
  // =========================================================================
  const SCRATCH_CARDS = [
    { id: 'sc20', name: '喜相逢 · 福星高照', price: 20, maxPrize: 250000, icon: '🧧',
      desc: '街角小店最火 ¥20 即开票，搏一搏单车变摩托，最高刮出 ¥25万！',
      tiers: [
        { p: 0.0007, prize: 250000, label: '🏆 刮出特等奖 ¥25万！' },
        { p: 0.0045, prize: 10000, label: '🔥 一等奖 ¥10,000！' },
        { p: 0.020, prize: 1000, label: '✨ 幸运中奖 ¥1,000！' },
        { p: 0.075, prize: 100, label: '🎉 喜中 ¥100！' },
        { p: 0.16, prize: 40, label: '小赚翻倍 ¥40' },
        { p: 0.20, prize: 20, label: '保本回血 ¥20' }
      ]
    },
    { id: 'sc50', name: '黄金满贯 · 暴富密码', price: 50, maxPrize: 600000, icon: '🪙',
      desc: '网红爆款 ¥50 大面值刮刮乐，中奖面更高，最高直接刮走 ¥60万！',
      tiers: [
        { p: 0.0008, prize: 600000, label: '🏆 惊天特等奖 ¥60万！' },
        { p: 0.0055, prize: 25000, label: '🔥 超级大奖 ¥25,000！' },
        { p: 0.025, prize: 2000, label: '✨ 爆中 ¥2,000！' },
        { p: 0.085, prize: 200, label: '🎉 喜中 ¥200！' },
        { p: 0.16, prize: 100, label: '翻倍喜中 ¥100' },
        { p: 0.18, prize: 50, label: '回本 ¥50' }
      ]
    },
    { id: 'sc100', name: '翡翠至尊 · 百万头奖', price: 100, maxPrize: 1000000, icon: '💎',
      desc: '土豪专属 ¥100 典藏版，一张定乾坤，最高头奖整整 ¥100万！',
      tiers: [
        { p: 0.0009, prize: 1000000, label: '👑 百万特等奖 ¥100万！！' },
        { p: 0.006, prize: 50000, label: '🔥 巨奖 ¥50,000！' },
        { p: 0.028, prize: 5000, label: '✨ 大吉 ¥5,000！' },
        { p: 0.09, prize: 500, label: '🎉 喜中 ¥500！' },
        { p: 0.16, prize: 200, label: '翻倍 ¥200' },
        { p: 0.17, prize: 100, label: '保本 ¥100' }
      ]
    }
  ];

  const SPORTS_MATCH_POOL = [
    { league: '⚽ 欧冠淘汰赛', home: '皇家马德里', away: '曼城', odds: [2.15, 3.35, 2.75] },
    { league: '🏀 NBA 抢七大战', home: '洛杉矶湖人', away: '波士顿凯尔特人', odds: [2.35, 4.60, 1.85] },
    { league: '⚽ 英超榜首战', home: '阿森纳', away: '利物浦', odds: [2.25, 3.25, 2.65] },
    { league: '⚽ 世预赛生死战', home: '国足主场', away: '劲旅客队', odds: [4.20, 3.30, 1.65] },
    { league: '🎮 全球总决赛S赛', home: 'LPL一号种子', away: 'LCK银河战舰', odds: [2.45, 4.50, 1.80] },
    { league: '⚽ 西甲国家德比', home: '巴塞罗那', away: '皇家马德里', odds: [2.40, 3.40, 2.45] },
    { league: '🏀 季后赛西部决赛', home: '丹佛掘金', away: '金州勇士', odds: [1.90, 4.80, 2.30] },
    { league: '⚽ 意甲米兰德比', home: '国际米兰', away: 'AC米兰', odds: [1.95, 3.35, 3.20] }
  ];

  // =========================================================================
  // 6. v5.6 全阶段常规选项与突发事件大扩容（大幅降低重复感）
  // =========================================================================
  const EXTRA_STAGE_CHOICES = {
    infant: [
      { id: 'inf_music', slot: 'grow', title: '听古典乐与童谣磨耳朵 · 节奏感拉满', tag: '音乐启蒙', desc: '跟着节拍拍小手摇晃，艺术感知悄悄萌芽！', preview: '魅力+3 · 智力+2 · 心态+4', run: (st, a) => ({ text: '听到欢快旋律就手舞足蹈，全家夸你天生乐感好！', deltas: a.delta(st, { charm: 3, intellect: 2, mood: 4 }) }) },
      { id: 'inf_zoo', slot: 'health', title: '逛动物园看大熊猫与长颈鹿', tag: '探索自然', desc: '第一次见到毛茸茸的大动物，眼睛瞪得圆溜溜！', preview: '心态+6 · 智力+2 · 健康+2', run: (st, a) => ({ text: '指着大熊猫咯咯笑了一整天，回家睡得格外香甜！', deltas: a.delta(st, { mood: 6, intellect: 2, health: 2 }) }) },
      { id: 'inf_blocks', slot: 'grow', title: '挑战大颗粒积木搭高塔', tag: '动手协调', desc: '推倒重来乐此不疲，空间思维与手眼协调稳步提升。', preview: '智力+4 · 心态+3', run: (st, a) => ({ text: '居然一口气搭出十层不倒的城堡，爸妈赶紧拍照发朋友圈！', deltas: a.delta(st, { intellect: 4, mood: 3 }) }) },
      { id: 'inf_swim', slot: 'health', title: '婴儿恒温抚触游泳课', tag: '体格启蒙', desc: '在水里扑腾得像条小鱼，胃口和睡眠都变好了！', preview: '健康+5 · 心态+4', run: (st, a) => ({ text: '游完泳一口气喝完一大瓶奶，小身板越来越结实！', deltas: a.delta(st, { health: 5, mood: 4 }) }) }
    ],
    kindergarten: [
      { id: 'kg_lego', slot: 'grow', title: '拼装机械齿轮乐高 · 当小小发明家', tag: '逻辑启蒙', desc: '照着图纸专注拼了整个下午，逻辑和耐心同步飙升！', preview: '智力+4 · 心态+3', run: (st, a) => ({ text: '拼出能转动的摩天轮，在幼儿园展示角火了一周！', deltas: a.delta(st, { intellect: 4, mood: 3 }) }) },
      { id: 'kg_bike', slot: 'health', title: '公园练习平衡车与小轮滑', tag: '运动达人', desc: '摔了两跤拍拍灰爬起来继续冲，平衡感一流！', preview: '健康+5 · 魅力+2 · 心态+4', run: (st, a) => ({ text: '在小区广场滑得风驰电掣，成了小朋友里的孩子王！', deltas: a.delta(st, { health: 5, charm: 2, mood: 4 }) }) },
      { id: 'kg_bake', slot: 'social', title: '和爸妈一起揉面烤手工小饼干', tag: '温馨亲子', desc: '脸上沾满面粉笑成花猫，亲子关系甜度拉满！', preview: '心态+6 · 情商+2 · 父母亲密+4', run: (st, a) => { if (st.parents) st.parents.relation = a.clamp(st.parents.relation + 4, 0, 100); return { text: '烤出香喷喷的小熊饼干分给邻居，大家直夸你心灵手巧！', deltas: a.delta(st, { mood: 6, eq: 2 }) }; } },
      { id: 'kg_story', slot: 'social', title: '主动上台讲童话故事当小小主持人', tag: '表达自信', desc: '声音洪亮表情丰富，从小练就大场面不怯场的胆量！', preview: '情商+4 · 魅力+4 · 心态+3', run: (st, a) => ({ text: '讲完故事收获雷鸣般掌声，老师奖了你三朵小红花！', deltas: a.delta(st, { eq: 4, charm: 4, mood: 3 }) }) }
    ],
    primary: [
      { id: 'pri_robot', slot: 'grow', title: '报名少儿编程与机器人社团', tag: '科技新星', desc: '写代码让小车自动循迹避障，理科思维遥遥领先！', preview: '智力+5 · 学业+4 · 心态+2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 4, 0, 100); return { text: '带队拿到区里青少年科创二等奖，科技感直接拉满！', deltas: a.delta(st, { intellect: 5, mood: 2 }) }; } },
      { id: 'pri_calli', slot: 'grow', title: '静心练硬笔书法与古诗背诵', tag: '腹有诗书', desc: '字迹工整清秀，语文作文卷面分直接起飞！', preview: '智力+3 · 魅力+3 · 心态+3', run: (st, a) => ({ text: '一笔一划写出全班最漂亮的作业本，语文老师天天拿你当范本！', deltas: a.delta(st, { intellect: 3, charm: 3, mood: 3 }) }) },
      { id: 'pri_camp', slot: 'health', title: '参加野外自然研学夏令营', tag: '独立历练', desc: '自己搭帐篷辨认植物星空，离开父母也能照顾好自己！', preview: '健康+5 · 情商+3 · 心态+5', run: (st, a) => ({ text: '在山谷里看见漫天银河，胆量和独立性突飞猛进！', deltas: a.delta(st, { health: 5, eq: 3, mood: 5 }) }) },
      { id: 'pri_market', slot: 'wealth', title: '参加校园跳蚤市场摆摊卖旧书玩具', tag: '财商启蒙', desc: '自己定价、吆喝讲价，人生第一桶零花钱到手！', preview: '现金+¥350 · 情商+4 · 心态+4', run: (st, a) => { st.finance.cash += 350; return { text: '巧舌如簧清光全部闲置，喜提 ¥350 巨款，初尝经商乐趣！', deltas: a.delta(st, { eq: 4, mood: 4 }) }; } },
      { id: 'pri_swim', slot: 'health', title: '苦练自由泳与体能拉伸', tag: '强身健体', desc: '坚持一季体育课次次满分，个子也悄悄往上蹿！', preview: '健康+6 · 魅力+2 · 心态+3', run: (st, a) => ({ text: '游得像条小飞鱼，校运会轻松拿下年级前三！', deltas: a.delta(st, { health: 6, charm: 2, mood: 3 }) }) }
    ],
    middle: [
      { id: 'mid_debate', slot: 'social', title: '加入校辩论队 · 舌战群儒练口才', tag: '思辨达人', desc: '查资料、写立论、拆漏洞，逻辑和表达能力双双起飞！', preview: '情商+4 · 智力+3 · 魅力+3', run: (st, a) => ({ text: '决赛一辩陈词技惊四座，喜提“最佳辩手”奖杯！', deltas: a.delta(st, { eq: 4, intellect: 3, charm: 3, mood: 4 }) }) },
      { id: 'mid_band', slot: 'wild', title: '和同学组校园乐队排练吉他/架子鼓', tag: '青春滚烫', desc: '艺术节一曲燃爆操场，全年级都知道你的名字！', preview: '魅力+6 · 心态+7 · 学业-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort - 2, 0, 100); return { text: '聚光灯下扫弦的瞬间，台下尖叫声掀翻屋顶，青春无悔！', deltas: a.delta(st, { charm: 6, mood: 7, eq: 2 }) }; } },
      { id: 'mid_lab', slot: 'grow', title: '泡在物理化学实验室搞趣味实验', tag: '理科狂人', desc: '把课本公式变成亲手做出的奇妙反应，理综开窍！', preview: '智力+5 · 学业+5', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); return { text: '实验报告被老师评为典范，物理化学从此稳居前列！', deltas: a.delta(st, { intellect: 5, mood: 2 }) }; } },
      { id: 'mid_bball', slot: 'health', title: '放学雷打不动打篮球/踢足球', tag: '热血球场', desc: '挥洒汗水释放学业压力，长高塑形两不误！', preview: '健康+6 · 魅力+3 · 心态+5', run: (st, a) => ({ text: '班级联赛砍下全场最高分，球技和兄弟情一起升温！', deltas: a.delta(st, { health: 6, charm: 3, mood: 5 }) }) },
      { id: 'mid_essay', slot: 'wealth', title: '给青少年杂志投稿科幻/青春小说', tag: '小小作家', desc: '把脑洞写成文字居然过稿了，收到人生第一笔稿费！', preview: '现金+¥800 · 智力+3 · 魅力+3', run: (st, a) => { st.finance.cash += 800; return { text: '印着自己名字的杂志寄到学校，稿费 ¥800 请死党喝奶茶！', deltas: a.delta(st, { intellect: 3, charm: 3, mood: 6 }) }; } }
    ],
    high: [
      { id: 'hi_oly', slot: 'grow', title: '冲刺数学/信息学学科竞赛集训', tag: '竞赛尖兵', desc: '高强度硬核刷题，打通降维打击高考的任督二脉！', preview: '智力+6 · 学业+7 · 健康-2', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 7, 0, 100); return { text: '省赛拿到亮眼名次，回来看高考压轴题简直如履平地！', deltas: a.delta(st, { intellect: 6, health: -2, mood: 3 }) }; } },
      { id: 'hi_study_grp', slot: 'social', title: '和学霸同桌组晚自习互助小组', tag: '共同进步', desc: '互相讲题查漏补缺，备考路上不再孤单！', preview: '智力+4 · 情商+3 · 心态+4', run: (st, a) => { st.education.studyEffort = a.clamp(st.education.studyEffort + 5, 0, 100); return { text: '你讲数学他讲英语，两人模拟考双双杀进年级前五十！', deltas: a.delta(st, { intellect: 4, eq: 3, mood: 4 }) }; } },
      { id: 'hi_run', slot: 'health', title: '晚自习后夜跑操场五公里减压', tag: '自律燃脂', desc: '风吹散了刷题的烦躁，睡得更香、白天才有精力卷！', preview: '健康+6 · 心态+6 · 精力+4', run: (st, a) => ({ text: '戴着耳机在操场跑完五公里，焦虑清零、精神焕发！', deltas: a.delta(st, { health: 6, mood: 6, energy: 4 }) }) },
      { id: 'hi_note', slot: 'wealth', title: '整理各科高分错题笔记卖给学弟学妹', tag: '学霸变现', desc: '排版清晰、重点突出，成了学校打印店爆款资料！', preview: '现金+¥1,800 · 智力+3 · 情商+2', run: (st, a) => { st.finance.cash += 1800; return { text: '笔记一传十十传百，轻松入账 ¥1,800，自己顺带又复习了一遍！', deltas: a.delta(st, { intellect: 3, eq: 2, mood: 4 }) }; } },
      { id: 'hi_speech', slot: 'social', title: '百日誓师/校庆晚会担任学生代表发言', tag: '校园焦点', desc: '脱稿演讲金句频出，自信气质惊艳全校师生！', preview: '魅力+5 · 情商+4 · 心态+5', run: (st, a) => ({ text: '演讲视频在校友群刷屏，整个人气场都打开了！', deltas: a.delta(st, { charm: 5, eq: 4, mood: 5 }) }) }
    ],
    university: [
      { id: 'uni_intern', slot: 'wealth', title: '寒暑假进头部名企做硬核实习', tag: '履历镀金', desc: '提前摸清职场规则、攒下亮眼简历，还能拿实习工资！', preview: '现金+¥1.2万 · 情商+4 · 智力+3', run: (st, a) => { st.finance.cash += 12000; return { text: '实习表现优异拿下部门主管亲笔推荐信，还净攒 ¥1.2万！', deltas: a.delta(st, { eq: 4, intellect: 3, mood: 3, health: -2 }) }; } },
      { id: 'uni_exchange', slot: 'grow', title: '申请海外名校一学期交换生项目', tag: '国际视野', desc: '走出舒适圈看世界，英语口语与跨文化眼界暴涨！', preview: '花¥1.5万 · 智力+5 · 魅力+4 · 心态+6', cost: 15000, run: (st, a) => { st.finance.cash -= 15000; return { text: '在异国校园结交各国好友，格局和履历含金量直接跃升！', deltas: a.delta(st, { intellect: 5, charm: 4, mood: 6 }) }; } },
      { id: 'uni_tutor', slot: 'wealth', title: '周末做高三一对一金牌家教', tag: '知识变现', desc: '时薪高还体面，顺带锻炼了沟通与耐心！', preview: '现金+¥6,500 · 情商+3 · 智力+2', run: (st, a) => { st.finance.cash += 6500; return { text: '学生月考猛涨40分，家长大方结款 ¥6,500 还给你介绍了新学员！', deltas: a.delta(st, { eq: 3, intellect: 2, mood: 3 }) }; } },
      { id: 'uni_hack', slot: 'grow', title: '组队参加全国大学生创新创业/编程大赛', tag: '硬核获奖', desc: '通宵打磨作品站上全国领奖台，简历直接封神！', preview: '现金+¥8,000 · 智力+5 · 情商+3 · 健康-3', run: (st, a) => { st.finance.cash += 8000; return { text: '一举斩获全国金奖与 ¥8,000 奖金，多家投资人现场递名片！', deltas: a.delta(st, { intellect: 5, eq: 3, health: -3, mood: 6 }) }; } },
      { id: 'uni_fit', slot: 'health', title: '泡学校健身房 + 戒掉深夜泡面外卖', tag: '校园蜕变', desc: '大学四年是最好的整容院，体态气质脱胎换骨！', preview: '健康+6 · 魅力+5 · 心态+4', run: (st, a) => ({ text: '体脂率降到完美区间，连暗恋对象都主动找你借笔记！', deltas: a.delta(st, { health: 6, charm: 5, mood: 4 }) }) },
      { id: 'uni_club', slot: 'social', title: '竞选学生会/热门社团社长拉赞助', tag: '社牛历练', desc: '从零拉来商铺赞助办百人音乐节，资源整合能力大涨！', preview: '情商+5 · 魅力+4 · 现金+¥2,500', run: (st, a) => { st.finance.cash += 2500; return { text: '活动办得风生水起，赞助商直接邀你毕业后去市场部！', deltas: a.delta(st, { eq: 5, charm: 4, mood: 4 }) }; } }
    ],
    work: [
      { id: 'wk_cert', slot: 'grow', title: '利用周末考取行业高含金量执业资格证', tag: '硬核加薪', desc: 'CPA/一建/软考/PMP 拿证即身价倍增，公司还发津贴！', preview: '智力+4 · 奖金+¥1.5万 · 健康-2', run: (st, a) => { st.finance.cash += 15000; if (st.career.hasJob) st.career.quarterlySalary = a.round(st.career.quarterlySalary * 1.05); return { text: '一把考过核心资格证！单位发了 ¥1.5万 津贴还顺手调了薪！', deltas: a.delta(st, { intellect: 4, health: -2, mood: 5 }) }; } },
      { id: 'wk_cross', slot: 'grow', cond: (s) => s.career.hasJob && !s.career.isRetired, title: '主动请缨牵头跨部门重点攻坚项目', tag: '升职跳板', desc: '别人躲着走的硬骨头你来啃，做成了就是升职头号功臣！', preview: '绩效+14 · 情商+4 · 精力-5', run: (st, a) => { st.career.performance = a.clamp((st.career.performance || 50) + 14, 0, 100); return { text: '硬是把卡壳半年的跨部门项目推上线，大老板在全员会上点名表扬！', deltas: a.delta(st, { eq: 4, intellect: 2, energy: -5, mood: 4 }) }; } },
      { id: 'wk_mentor', slot: 'social', title: '请行业前辈喝茶复盘 · 破除职业瓶颈', tag: '贵人指路', desc: '听君一席话胜读十年书，避开隐形职场大坑！', preview: '花¥1,200 · 情商+5 · 智力+3', cost: 1200, run: (st, a) => { st.finance.cash -= 1200; return { text: '前辈一针见血点破行业周期与升迁潜规则，你豁然开朗！', deltas: a.delta(st, { eq: 5, intellect: 3, mood: 4 }) }; } },
      { id: 'wk_podcast', slot: 'wealth', title: '下班录播客/写干货公众号攒长尾流量', tag: '轻资产副业', desc: '把踩过的坑和行业洞察做成内容资产，越老越吃香！', preview: '现金+¥8千~2.8万 · 魅力+4 · 情商+2', run: (st, a) => { const g = a.round(a.rand(8000, 28000)); st.finance.cash += g; return { text: '一期深度复盘冲上热门榜，赞助与打赏净赚 ' + a.money(g) + '！', deltas: a.delta(st, { charm: 4, eq: 2, mood: 4 }) }; } },
      { id: 'wk_flip', slot: 'wealth', title: '低买高卖闲置数码/限量潮玩做小倒爷', tag: '精明副业', desc: '靠信息差赚点零花钱，零风险练就市场敏感度！', preview: '现金+¥6千~2万 · 情商+3', run: (st, a) => { const g = a.round(a.rand(6000, 20000)); st.finance.cash += g; return { text: '淘到几件稀缺绝版货转手卖出，轻松赚进 ' + a.money(g) + ' 差价！', deltas: a.delta(st, { eq: 3, mood: 4 }) }; } },
      { id: 'wk_cook_meal', slot: 'health', title: '戒掉重油外卖 · 坚持自备低脂健康工作餐', tag: '饮食养生', desc: '省钱又控糖控油，告别饭困和脂肪肝预警！', preview: '健康+5 · 现金+¥3,000 · 心态+3', run: (st, a) => { st.finance.cash += 3000; if (st.body) st.body.diet = a.clamp((st.body.diet ?? 60) + 12, 5, 100); return { text: '自己带饭一季省下 ¥3,000，饮食健康度大涨，整个人清爽轻盈！', deltas: a.delta(st, { health: 5, mood: 3 }) }; } },
      { id: 'wk_marathon', slot: 'health', title: '备战城市半程马拉松 · 彻底唤醒体能', tag: '自律燃魂', desc: '咬牙冲过终点挂上奖牌的那一刻，多巴胺炸裂！', preview: '健康+7 · 魅力+3 · 心态+6', run: (st, a) => { if (st.body) st.body.exercise = a.clamp((st.body.exercise ?? 50) + 14, 5, 100); return { text: '成功完赛半马晒出奖牌，朋友圈点赞破百，体能锻炼度直线飙升！', deltas: a.delta(st, { health: 7, charm: 3, mood: 6 }) }; } },
      { id: 'wk_sleep', slot: 'health', title: '推掉无效社交 · 每天十点半准时睡觉', tag: '养发回血', desc: '最好的医美和生发药就是高质量深度睡眠！', preview: '精力+12 · 健康+5 · 发量+4', run: (st, a) => { if (st.body) st.body.hair = a.clamp((st.body.hair ?? 92) + 4, 5, 100); return { text: '连睡一季好觉，黑眼圈消失、掉发明显变少，精力满格！', deltas: a.delta(st, { energy: 12, health: 5, mood: 4 }) }; } },
      { id: 'wk_bookclub', slot: 'grow', title: '参加城市线下读书会与思辨沙龙', tag: '精神丰盈', desc: '和不同行业有趣灵魂碰撞思想，拓宽认知边界！', preview: '智力+4 · 情商+3 · 心态+5', run: (st, a) => ({ text: '精读三本经典好书并结识两位挚友，内心久违地平静充实。', deltas: a.delta(st, { intellect: 4, eq: 3, mood: 5 }) }) },
      { id: 'wk_camp_kid', slot: 'social', cond: (s) => s.children.length > 0, title: '周末带孩子去郊外露营观星做手工', tag: '满分家长', desc: '放下手机全心陪伴，给孩子留下一辈子难忘的童年记忆！', preview: '花¥1,800 · 亲子+10 · 心态+7', cost: 1800, run: (st, a) => { st.finance.cash -= 1800; for (const c of st.children) { c.bond = a.clamp(c.bond + 10, 0, 100); c.happiness = a.clamp(c.happiness + 8, 0, 100); } return { text: '帐篷外萤火虫飞舞，孩子抱着你说“你是世界上最好的爸/妈”！', deltas: a.delta(st, { mood: 7, health: 2 }) }; } },
      { id: 'wk_date_night', slot: 'social', cond: (s) => Boolean(s.romance.partner), title: '重温恋爱仪式感 · 精心策划纪念日惊喜', tag: '感情保鲜', desc: '再忙也不能把日子过成白开水，小浪漫最暖人心！', preview: '花¥3,200 · 伴侣感情+12 · 心态+6', cost: 3200, run: (st, a) => { st.finance.cash -= 3200; st.romance.partner.affection = a.clamp(st.romance.partner.affection + 12, 0, 100); return { text: '烛光晚餐加手写卡片让伴侣感动落泪，感情甜度直接拉满！', deltas: a.delta(st, { mood: 6, charm: 2 }) }; } },
      { id: 'wk_law', slot: 'grow', title: '系统学习劳动法、合同法与家庭资产配置', tag: '防坑护盾', desc: '懂法懂规则才能守住辛苦挣来的每一分血汗钱！', preview: '智力+4 · 情商+3 · 心态+2', run: (st, a) => ({ text: '补齐法律与财税短板，签合同看条款一眼识破霸王陷阱！', deltas: a.delta(st, { intellect: 4, eq: 3, mood: 2 }) }) },
      { id: 'wk_old_friend', slot: 'social', title: '约多年死党深夜大排档叙旧畅谈', tag: '情绪出口', desc: '不用装体面也不用聊KPI，吐槽完满血复活！', preview: '花¥600 · 心态+8 · 情商+3', cost: 600, run: (st, a) => { st.finance.cash -= 600; return { text: '一顿烧烤聊到后半夜，积攒半年的委屈全化成哈哈大笑！', deltas: a.delta(st, { mood: 8, eq: 3 }) }; } },
      { id: 'wk_declutter', slot: 'wild', title: '全屋断舍离 + 挂二手平台回血', tag: '清爽回血', desc: '卖掉吃灰的电子产品和闲置衣物，家里宽敞了钱包也鼓了！', preview: '现金+¥5,500 · 心态+5', run: (st, a) => { st.finance.cash += 5500; return { text: '清出三大箱闲置卖出 ¥5,500，屋子亮堂得像刚搬新家！', deltas: a.delta(st, { mood: 5, health: 1 }) }; } }
    ],
    retired: [
      { id: 'ret_fish', slot: 'health', title: '背上钓箱去水库野钓一整天', tag: '悠然垂钓', desc: '不为鱼获只为静心，顺手钓条大草鱼回家炖汤！', preview: '健康+4 · 心态+8 · 饮食+4', run: (st, a) => { if (st.body) st.body.diet = a.clamp((st.body.diet ?? 60) + 4, 5, 100); return { text: '拉起一条八斤大青鱼引来钓友围观拍照，今晚鱼汤鲜掉眉毛！', deltas: a.delta(st, { health: 4, mood: 8 }) }; } },
      { id: 'ret_choir', slot: 'social', title: '加入社区合唱团/戏曲社登台演出', tag: '银发风采', desc: '每天吊嗓子练肺活量，精气神十足不寂寞！', preview: '健康+4 · 魅力+4 · 心态+7', run: (st, a) => ({ text: '重阳晚会压轴献唱赢得满堂彩，精气神年轻了十岁！', deltas: a.delta(st, { health: 4, charm: 4, mood: 7 }) }) },
      { id: 'ret_train', slot: 'health', title: '坐慢火车/豪华游轮环游祖国大好河山', tag: '诗与远方', desc: '不赶行程慢看风景，把地图上想去的地方挨个打卡！', preview: '花¥1.2万 · 心态+11 · 健康+5', cost: 12000, run: (st, a) => { st.finance.cash -= 12000; return { text: '一路看遍江南烟雨与大漠孤烟，拍了上千张珍贵留影！', deltas: a.delta(st, { mood: 11, health: 5, charm: 2 }) }; } },
      { id: 'ret_photo', slot: 'grow', title: '扛起长焦相机去公园拍鸟拍花', tag: '老法师日常', desc: '早起追光锻炼脚力，作品还被本地画报收录！', preview: '健康+4 · 智力+3 · 心态+6', run: (st, a) => { if (st.body) st.body.exercise = a.clamp((st.body.exercise ?? 50) + 8, 5, 100); return { text: '蹲守两小时抓拍到翠鸟捕鱼神图，在摄影群被狂赞！', deltas: a.delta(st, { health: 4, intellect: 3, mood: 6 }) }; } },
      { id: 'ret_volunteer', slot: 'social', title: '担任社区调解员/青少年校外辅导员', tag: '德高望重', desc: '用一生阅历化解邻里矛盾、指导后辈，备感价值！', preview: '情商+4 · 心态+7 · 魅力+3', run: (st, a) => ({ text: '三言两语帮两户邻居握手言和，街坊见你都亲切喊一声老师！', deltas: a.delta(st, { eq: 4, mood: 7, charm: 3 }) }) },
      { id: 'ret_diet', slot: 'health', title: '钻研低盐低糖养生食谱 · 科学控三高', tag: '食疗长寿', desc: '少油少盐搭配杂粮深海鱼，把身体底子打牢！', preview: '健康+6 · 饮食+12 · 心态+3', run: (st, a) => { if (st.body) st.body.diet = a.clamp((st.body.diet ?? 60) + 12, 5, 100); return { text: '坚持科学食疗一季，血压血脂全部稳稳落回理想区间！', deltas: a.delta(st, { health: 6, mood: 3 }) }; } },
      { id: 'ret_vlog', slot: 'wild', title: '拍银发生活短视频分享人生智慧', tag: '网红前辈', desc: '金句通透温暖，意外圈粉数万年轻人天天催更！', preview: '现金+¥1万 · 魅力+5 · 心态+7', run: (st, a) => { st.finance.cash += 10000; return { text: '年轻人纷纷在评论区喊你“人间清醒老爷子/老太太”，还赚了 ¥1万 流量费！', deltas: a.delta(st, { charm: 5, mood: 7, intellect: 2 }) }; } },
      { id: 'ret_pet', slot: 'health', title: '领养一只温顺金毛/橘猫作伴每日遛弯', tag: '毛孩治愈', desc: '每天早晚遛狗雷打不动走六千步，再也不觉孤单！', preview: '健康+5 · 心态+9 · 锻炼+8', run: (st, a) => { if (st.body) st.body.exercise = a.clamp((st.body.exercise ?? 50) + 8, 5, 100); return { text: '毛孩子每天摇尾巴等你回家，散步时还认识了一群宠友！', deltas: a.delta(st, { health: 5, mood: 9 }) }; } }
    ]
  };
  for (const [k, extraArr] of Object.entries(EXTRA_STAGE_CHOICES)) {
    if (Array.isArray(STAGE_CHOICE_POOLS[k])) {
      STAGE_CHOICE_POOLS[k].push(...extraArr.map(item => ({ ...item, id: `v56_${item.id}` })));
    }
  }

  // 全人生阶段扩展突发事件池（40+条，由 rollQuarterIncident 按年龄段动态合并）
  const EXTRA_INCIDENTS = {
    child: [
      { good: true, tag: '童年奇遇', title: '抽中零食袋里隐藏金卡/游乐园免费门票', text: '拆开薯片居然掉出中奖券，全家周末免费畅玩游乐园！', fx: { mood: 7, cash: 500 } },
      { good: true, tag: '童年奇遇', title: '第一次独立学会骑两轮自行车！', text: '松开辅助轮稳稳冲出去几十米，风在耳边呼呼吹，骄傲极了！', fx: { health: 3, mood: 6, exercise: 6 } },
      { good: false, tag: '童年意外', title: '贪吃冰棍闹肚子上吐下泻', text: '偷吃三根雪糕半夜捂着肚子直打滚，被爸妈连夜送去诊所。', fx: { health: -4, mood: -4, diet: -4 } },
      { good: false, tag: '童年意外', title: '心爱玩具弄丢哭红了眼', text: '在公园玩沙子把最喜欢的变形金刚/娃娃落在了草丛里，找半天没找着。', fx: { mood: -5 } }
    ],
    school: [
      { good: true, tag: '校园奇遇', title: '校运会接力赛逆风翻盘夺冠！', text: '最后一棒咬牙反超两人冲线，全班同学冲上来把你高高抛起！', fx: { health: 4, charm: 4, mood: 8, exercise: 8 } },
      { good: true, tag: '校园奇遇', title: '黑板报/手抄报获全校一等奖', text: '熬了一个周末画的创意版面惊艳评委，收获满满成就感！', fx: { intellect: 2, charm: 3, mood: 6 } },
      { good: true, tag: '意外奇遇', title: '旧书摊淘到绝版漫画转手被收藏家高价买走', text: '花十块钱淘的品相完好老连环画，居然卖出了一笔小巨款！', fx: { cash: 1800, intellect: 2, mood: 6 } },
      { good: false, tag: '校园意外', title: '体育测试1000米跑岔气险些晕倒', text: '平时疏于锻炼冲刺太猛，腿软坐在操场喘了十分钟，下决心好好练体能！', fx: { health: -4, mood: -4, exercise: -3 } },
      { good: false, tag: '突发意外', title: '手机/游戏机被没收写两千字检讨', text: '被窝里偷偷打游戏发出亮光，被查房的爸妈抓了个现行！', fx: { mood: -6, energy: -4 } },
      { good: false, tag: '校园意外', title: '雨天没带伞淋成落汤鸡重感冒', text: '放学暴雨突袭一路狂奔回家，发烧请假三天落下不少笔记。', fx: { health: -5, mood: -3 } }
    ],
    uni: [
      { good: true, tag: '大学奇遇', title: '校园歌唱/街舞大赛视频意外破十万赞', text: '随手被同学拍的舞台直拍火出圈，好几个社团争着请你当嘉宾！', fx: { charm: 5, mood: 8, eq: 2 } },
      { good: true, tag: '大学奇遇', title: '帮导师整理课题数据获发科研劳务费', text: '熬了几个通宵把图表做得漂漂亮亮，导师大方发了一笔劳务费！', fx: { cash: 4500, intellect: 4, mood: 5 } },
      { good: true, tag: '大学奇遇', title: '二手教材与考研笔记在校园群卖爆', text: '毕业季整理的高清笔记供不应求，轻松赚出下学期生活费！', fx: { cash: 3200, eq: 3, mood: 4 } },
      { good: false, tag: '大学意外', title: '轻信校园兼职刷单差点被骗', text: '交了押金才发觉不对劲，赶紧报警止损，花钱买了个防骗教训！', fx: { cash: -1800, mood: -5, intellect: 2 } },
      { good: false, tag: '大学意外', title: '期末周通宵复习猛喝功能饮料心悸', text: '连熬两宿心脏砰砰狂跳，赶紧去校医院吸氧，再也不敢拿命换绩点！', fx: { health: -6, energy: -8, mood: -4 } },
      { good: false, tag: '突发意外', title: '宿舍空调故障遇极端酷暑整周失眠', text: '热得辗转反侧，白天上课哈欠连天，整季状态大打折扣。', fx: { energy: -7, mood: -5, health: -2 } }
    ],
    adult: [
      { good: true, tag: '职场喜讯', title: '年度核心专利/方案获奖金嘉奖', text: '你主导优化的流程为公司省下大笔成本，财务直接打来专项奖金！', fx: { cash: 22000, intellect: 2, mood: 7 } },
      { good: true, tag: '意外横财', title: '个税年度汇算意外退税一大笔！', text: '打开个税APP一算居然退税几千上万，感觉像白捡的快乐！', fx: { cash: 8500, mood: 6 } },
      { good: true, tag: '人脉奇遇', title: '高铁邻座聊投机竟结识行业大客户', text: '一路从宏观聊到实业，下车互换微信后竟然促成了一笔优质合作！', fx: { cash: 18000, eq: 4, mood: 6 } },
      { good: true, tag: '生活小确幸', title: '坚持早睡锻炼 · 熟人惊呼你逆生长了！', text: '老同学见面以为你去做了高端医美，其实全靠自律！', fx: { looks: 3, charm: 3, mood: 6, exercise: 5 } },
      { good: true, tag: '消费回血', title: '早年随手买的限量藏品/黄金饰品大涨', text: '整理抽屉翻出来一看行情翻了一大截，果断变现吃顿好的！', fx: { cash: 14000, mood: 6 } },
      { good: false, tag: '生活烦心事', title: '电信诈骗精准话术来袭 · 差点中招吓出一身汗', text: '对方竟报出你的姓名和快递单号，所幸最后一步警觉挂断，但折腾半天心有余悸。', fx: { mood: -4, intellect: 2 } },
      { good: false, tag: '消费踩坑', title: '健身房/理发店老板突然跑路！', text: '刚续费的年卡还没去几次就人去楼空，维权群里一片哀嚎。', fx: { cash: -4800, mood: -6 } },
      { good: false, tag: '生活事故', title: '手机摔碎主板数据抢救 + 换新机大出血', text: '下车手滑屏幕直接开花，修不如换，计划外支出让人肉疼！', fx: { cash: -6800, mood: -5 } },
      { good: false, tag: '职场烦心事', title: '重要汇报前电脑蓝屏未保存 · 通宵重写', text: '眼睁睁看着三小时心血化为乌有，硬着头皮重做到天亮，头发又掉了几根。', fx: { energy: -9, mood: -6, hair: -4 } },
      { good: false, tag: '生活事故', title: '暴雨天地下车库/阳台积水抢险折腾一整夜', text: '全家拿盆舀水忙到凌晨，虽然保住了家具，但腰酸背痛累瘫。', fx: { cash: -3200, health: -3, energy: -6, mood: -4 } },
      { good: false, tag: '人情破费', title: '国庆/春节撞上五场亲友婚礼“红色炸弹”', text: '一连五个周末吃席随份子，钱包瞬间瘪了一大块！', fx: { cash: -8000, eq: 2, mood: -3 } },
      { good: false, tag: '健康插曲', title: '智齿发炎半边脸肿成包子 · 拔牙受罪', text: '吃了一周流食瘦了两斤，终于明白牙疼真要命！', fx: { cash: -2400, health: -3, mood: -5, diet: -4 } }
    ],
    retired: [
      { good: true, tag: '晚年喜事', title: '老街坊评选“最美和谐家庭”获表彰', text: '儿孙孝顺、邻里和睦，社区送来大红喜报和慰问礼品！', fx: { mood: 8, charm: 3, cash: 3000 } },
      { good: true, tag: '晚年奇遇', title: '公园晨练结识退休名医 · 获赠独家养生方', text: '按老专家指点调整作息食谱，睡眠和精力肉眼可见变好！', fx: { health: 6, mood: 6, diet: 6 } },
      { good: true, tag: '晚年惊喜', title: '老同事登门拜访带回珍藏四十年的青春合影', text: '泛黄照片里意气风发的少年瞬间唤醒整段黄金岁月，热泪盈眶！', fx: { mood: 10, eq: 2 } },
      { good: true, tag: '晚年横财', title: '老单位补发历史工龄/独生子女专项补贴', text: '社保卡突然多出一笔补发款，正好拿去买点好茶和补品！', fx: { cash: 9600, mood: 7 } },
      { good: false, tag: '晚年隐患', title: '轻信免费领鸡蛋讲座 · 险些买下万元磁疗床垫', text: '销售一口一个“爸妈”哄得团团转，所幸最后清醒退单没吃大亏。', fx: { cash: -1500, mood: -4 } },
      { good: false, tag: '健康插曲', title: '换季老寒腿关节酸痛 · 做了一季针灸理疗', text: '阴雨天膝盖隐隐作痛，老实贴膏药保暖再也不敢贪凉。', fx: { cash: -3800, health: -5, mood: -3 } },
      { good: false, tag: '生活插曲', title: '智能手机误点扣费广告 · 找子女帮忙才取消', text: '莫名其妙被扣了好几个月会员费，气得直呼套路太深！', fx: { cash: -1200, mood: -4 } },
      { good: false, tag: '健康插曲', title: '牙口不好做了种植牙 · 花费不菲但终于能吃排骨了', text: '跑了好几趟口腔医院钱包瘦了一圈，好在以后吃饭香了！', fx: { cash: -12000, health: 2, diet: 6, mood: -2 } }
    ]
  };

  window.RJ_DATA = {
    FUND_CATEGORIES,
    FUND_CATALOG,
    STOCK_CATEGORIES,
    STOCK_CATALOG,
    MARKET_INTEL_TEMPLATES,
    ENTITY_CATEGORIES,
    ENTITY_CATALOG,
    STARTUP_CATEGORIES,
    STARTUP_CATALOG,
    STAGE_TITLES,
    STAGE_CHOICE_POOLS,
    EXTRA_INCIDENTS,
    DAILY_CATEGORIES,
    DAILY_ACTIVITIES,
    SCRATCH_CARDS,
    SPORTS_MATCH_POOL
  };
})();
