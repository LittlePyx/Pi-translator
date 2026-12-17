import type { LexicalLookup, LexicalLookupSense } from '../translation/types';
import { READING_WORDS } from './reading-words';
import { ambiguousCase } from './lookup-identity';

export interface OfflineWordHit {
  word: string;
  lemma: string;
  primaryMeaning: string;
  lexicalLookup: LexicalLookup;
}

interface ParsedLexiconEntry {
  pronunciation: string;
  senses: LexicalLookupSense[];
}

/**
 * Pure-local high-frequency academic, STEM, and general English lexicon.
 * Format per line: `headword|ipa|pos:meaning;pos:meaning`
 * Parsed lazily on first lookup with zero external network requests.
 */
const RAW_LEXICON = `
ablation|/əˈbleɪʃn/|n.:消融；消融实验
abstract|/ˈæbstrækt/|n.:摘要；抽象概念;adj.:抽象的;v.:提取；概括
accelerate|/əkˈseləreɪt/|v.:加速；促进
acceleration|/əkˌseləˈreɪʃn/|n.:加速度；加速
access|/ˈækses/|n.:访问；入口；获取权限;v.:访问；存取
accessible|/əkˈsesəbl/|adj.:可访问的；易懂的
accommodate|/əˈkɒmədeɪt/|v.:容纳；适应；兼顾
accompany|/əˈkʌmpəni/|v.:伴随；附带
accomplish|/əˈkʌmplɪʃ/|v.:完成；实现
accordance|/əˈkɔːdns/|n.:一致；依照
account|/əˈkaʊnt/|n.:解释；账户；描述;v.:解释；占比
accumulate|/əˈkjuːmjəleɪt/|v.:累积；积聚
accumulation|/əˌkjuːmjəˈleɪʃn/|n.:累积；堆积
accuracy|/ˈækjərəsi/|n.:准确率；精确度
accurate|/ˈækjərət/|adj.:准确的；精确的
achieve|/əˈtʃiːv/|v.:达到；实现；取得
achievement|/əˈtʃiːvmənt/|n.:成果；成就
acknowledge|/əkˈnɒlɪdʒ/|v.:承认；致谢；确认
acquire|/əˈkwaɪə(r)/|v.:获取；采集；习得
acquisition|/ˌækwɪˈzɪʃn/|n.:采集；获取；习得
activate|/ˈæktɪveɪt/|v.:激活；启动
activation|/ˌæktɪˈveɪʃn/|n.:激活；激活函数
adapt|/əˈdæpt/|v.:适应；适配；改编
adaptation|/ˌædæpˈteɪʃn/|n.:自适应；域适应；改编
adaptive|/əˈdæptɪv/|adj.:自适应的
adequate|/ˈædɪkwət/|adj.:充分的；足够的
adjacent|/əˈdʒeɪsnt/|adj.:相邻的；邻接的
adjust|/əˈdʒʌst/|v.:调整；校准
adjustment|/əˈdʒʌstmənt/|n.:调整；微调
adopt|/əˈdɒpt/|v.:采用；采纳
advance|/ədˈvɑːns/|n.:进展；突破;v.:推进；前进
advanced|/ədˈvɑːnst/|adj.:先进的；高阶的
advantage|/ədˈvɑːntɪdʒ/|n.:优势；优点
adversarial|/ˌædvəˈseəriəl/|adj.:对抗的；对抗性的
affect|/əˈfekt/|v.:影响；作用于
affinity|/əˈfɪnəti/|n.:亲和度；相似性；关联
aggregate|/ˈæɡrɪɡət/|v.:聚合；汇总;n.:总计;adj.:聚合的
aggregation|/ˌæɡrɪˈɡeɪʃn/|n.:聚合；汇集
albeit|/ˌɔːlˈbiːɪt/|conj.:尽管；虽然
algorithm|/ˈælɡərɪðəm/|n.:算法
algorithmic|/ˌælɡəˈrɪðmɪk/|adj.:算法的
align|/əˈlaɪn/|v.:对齐；校准；一致
alignment|/əˈlaɪnmənt/|n.:对齐；排列；校准
allocate|/ˈæləkeɪt/|v.:分配；配置
allocation|/ˌæləˈkeɪʃn/|n.:分配；内存分配
allow|/əˈlaʊ/|v.:允许；使得
alter|/ˈɔːltə(r)/|v.:改变；修改
alternative|/ɔːlˈtɜːnətɪv/|n.:替代方案;adj.:替代的；备选的
ambiguity|/ˌæmbɪˈɡjuːəti/|n.:歧义；模糊性
ambiguous|/æmˈbɪɡjuəs/|adj.:有歧义的；模棱两可的
ameliorate|/əˈmiːliəreɪt/|v.:改善；缓解
amount|/əˈmaʊnt/|n.:数量；总额;v.:总计；等同于
amplitude|/ˈæmplɪtjuːd/|n.:振幅；幅值
analogous|/əˈnæləɡəs/|adj.:类似的；可比拟的
analogy|/əˈnælədʒi/|n.:类比；相似
analysis|/əˈnæləsɪs/|n.:分析；解析
analytic|/ˌænəˈlɪtɪk/|adj.:解析的；分析的
analytical|/ˌænəˈlɪtɪkl/|adj.:解析的；分析法的
analyze|/ˈænəlaɪz/|v.:分析；剖析
anchor|/ˈæŋkə(r)/|n.:锚点；基准框;v.:固定；锚定
isotropy|/aɪˈsɒtrəpi/|n.:各向同性
anisotropy|/ˌænaɪˈsɒtrəpi/|n.:各向异性
annotate|/ˈænəteɪt/|v.:标注；注释
annotation|/ˌænəˈteɪʃn/|n.:标注；注释
anomaly|/əˈnɒməli/|n.:异常；反常现象
anonymous|/əˈnɒnɪməs/|adj.:匿名的
anticipate|/ænˈtɪsɪpeɪt/|v.:预期；预料
apparatus|/ˌæpəˈreɪtəs/|n.:装置；仪器
apparent|/əˈpærənt/|adj.:明显的；表观的
appeal|/əˈpiːl/|n.:吸引力；诉求;v.:呼吁；吸引
appear|/əˈpɪə(r)/|v.:出现；显得
append|/əˈpend/|v.:追加；附加
appendix|/əˈpendɪks/|n.:附录
applicable|/əˈplɪkəbl/|adj.:适用的；可应用的
application|/ˌæplɪˈkeɪʃn/|n.:应用；申请；应用程序
apply|/əˈplaɪ/|v.:应用；施加；适用
approach|/əˈprəʊtʃ/|n.:方法；途径;v.:接近；处理
appropriate|/əˈprəʊpriət/|adj.:恰当的；合适的
approximate|/əˈprɒksɪmət/|adj.:近似的;v.:近似计算；逼近
approximation|/əˌprɒksɪˈmeɪʃn/|n.:近似；逼近
arbitrary|/ˈɑːbɪtrəri/|adj.:任意的；武断的
architecture|/ˈɑːkɪtektʃə(r)/|n.:架构；体系结构
archive|/ˈɑːkaɪv/|n.:归档；档案库;v.:归档
area|/ˈeəriə/|n.:面积；区域；领域
argue|/ˈɑːɡjuː/|v.:论证；认为；主张
argument|/ˈɑːɡjumənt/|n.:论点；参数；自变量
arise|/əˈraɪz/|v.:出现；产生；源于
arithmetic|/əˈrɪθmətɪk/|n.:算术；运算;adj.:算术的
arrange|/əˈreɪndʒ/|v.:排列；布置；安排
array|/əˈreɪ/|n.:数组；阵列
artifact|/ˈɑːtɪfækt/|n.:伪影；人工痕迹；产物
artificial|/ˌɑːtɪˈfɪʃl/|adj.:人工的；人造的
ascertain|/ˌæsəˈteɪn/|v.:查明；确定
aspect|/ˈæspekt/|n.:方面；长宽比（aspect ratio）
assemble|/əˈsembl/|v.:组装；汇集；汇编
assert|/əˈsɜːt/|v.:断言；主张
assertion|/əˈsɜːʃn/|n.:断言；论断
assess|/əˈses/|v.:评估；评定
assessment|/əˈsesmənt/|n.:评估；评价
assign|/əˈsaɪn/|v.:分配；赋值；指派
assignment|/əˈsaɪnmənt/|n.:分配；赋值；任务
assist|/əˈsɪst/|v.:辅助；协助
associate|/əˈsəʊsieɪt/|v.:关联；联系;adj.:副的；关联的
assume|/əˈsjuːm/|v.:假设；假定；承担
assumption|/əˈsʌmpʃn/|n.:假设；前提条件
asymptotic|/ˌæsɪmpˈtɒtɪk/|adj.:渐近的
asynchronous|/eɪˈsɪŋkrənəs/|adj.:异步的
attain|/əˈteɪn/|v.:达到；获得
attempt|/əˈtempt/|v.:尝试；试图;n.:尝试
attention|/əˈtenʃn/|n.:注意力；注意力机制
attenuate|/əˈtenjueɪt/|v.:衰减；减弱
attenuation|/əˌtenjuˈeɪʃn/|n.:衰减；削弱
attribute|/ˈætrɪbjuːt/|n.:属性；特征;v.:归因于
augment|/ɔːɡˈment/|v.:增强；扩充
augmentation|/ˌɔːɡmenˈteɪʃn/|n.:数据增强；扩充
authentic|/ɔːˈθentɪk/|adj.:真实的；可靠的
authenticate|/ɔːˈθentɪkeɪt/|v.:认证；鉴权
authority|/ɔːˈθɒrəti/|n.:权威；权限；机构
automate|/ˈɔːtəmeɪt/|v.:自动化
automatic|/ˌɔːtəˈmætɪk/|adj.:自动的
autonomous|/ɔːˈtɒnəməs/|adj.:自主的；自治的
autoregressive|/ˌɔːtəʊrɪˈɡresɪv/|adj.:自回归的
auxiliary|/ɔːɡˈzɪliəri/|adj.:辅助的;n.:辅助项
available|/əˈveɪləbl/|adj.:可用的；可获得的
average|/ˈævərɪdʒ/|n.:平均值;adj.:平均的;v.:取平均
avoid|/əˈvɔɪd/|v.:避免；规避
aware|/əˈweə(r)/|adj.:感知的；意识到的
axis|/ˈæksɪs/|n.:轴；坐标轴
backbone|/ˈbækbəʊn/|n.:主干网络；核心支柱
background|/ˈbækɡraʊnd/|n.:背景；后台
backpropagation|/ˌbækprɒpəˈɡeɪʃn/|n.:反向传播
balance|/ˈbæləns/|n.:平衡；均衡;v.:权衡；使平衡
bandwidth|/ˈbændwɪdθ/|n.:带宽；频带宽度
barrier|/ˈbæriə(r)/|n.:屏障；障碍；壁垒
baseline|/ˈbeɪslaɪn/|n.:基线模型；基准线
basic|/ˈbeɪsɪk/|adj.:基本的；基础的
basis|/ˈbeɪsɪs/|n.:基础；基底；基函数
batch|/bætʃ/|n.:批次；批量;v.:分批处理
bayesian|/ˈbeɪziən/|adj.:贝叶斯的
beam|/biːm/|n.:光束；波束；束搜索（beam search）
bearing|/ˈbeərɪŋ/|n.:关系；方位；轴承
behavior|/bɪˈheɪvjə(r)/|n.:行为；特性；表现
benchmark|/ˈbentʃmɑːk/|n.:基准测试；基准数据集;v.:进行基准评测
benefit|/ˈbenɪfɪt/|n.:益处；收益;v.:受益于；有益于
benign|/bɪˈnaɪn/|adj.:良性的；无害的
beyond|/bɪˈjɒnd/|prep.:超出；除…之外
bias|/ˈbaɪəs/|n.:偏置；偏差；偏见;v.:使产生偏差
bidirectional|/ˌbaɪdəˈrekʃənl/|adj.:双向的
bifurcation|/ˌbaɪfəˈkeɪʃn/|n.:分岔；分支
bilinear|/ˌbaɪˈlɪniə(r)/|adj.:双线性的
binary|/ˈbaɪnəri/|adj.:二元的；二进制的
bind|/baɪnd/|v.:绑定；结合；约束
bipartite|/ˌbaɪˈpɑːtaɪt/|adj.:二部图的；双边的
block|/blɒk/|n.:模块；块;v.:阻塞；拦截
blur|/blɜː(r)/|n.:模糊;v.:使模糊
boost|/buːst/|v.:提升；增强;n.:提升
bottleneck|/ˈbɒtlnek/|n.:瓶颈；瓶颈层
bound|/baʊnd/|n.:界；上下界;adj.:受限于;v.:限制；定界
boundary|/ˈbaʊndri/|n.:边界；边值
branch|/brɑːntʃ/|n.:分支；支路;v.:分叉
breadth|/bredθ/|n.:广度；宽度
breakthrough|/ˈbreɪkθruː/|n.:突破；重大进展
brief|/briːf/|adj.:简短的；概要的;n.:摘要
broad|/brɔːd/|adj.:广泛的；宽阔的
broadcast|/ˈbrɔːdkɑːst/|v.:广播；张量广播;n.:广播
browser|/ˈbraʊzə(r)/|n.:浏览器
budget|/ˈbʌdʒɪt/|n.:预算；计算开销上限
buffer|/ˈbʌfə(r)/|n.:缓冲区；缓存;v.:缓冲
build|/bɪld/|v.:构建；建立;n.:构建版本
bundle|/ˈbʌndl/|n.:束；包;v.:打包
bypass|/ˈbaɪpɑːs/|v.:绕过；旁路;n.:旁路
cache|/kæʃ/|n.:缓存;v.:缓存
calculate|/ˈkælkjuleɪt/|v.:计算；推算
calculation|/ˌkælkjuˈleɪʃn/|n.:计算
calibrate|/ˈkælɪbreɪt/|v.:校准；标定
calibration|/ˌkælɪˈbreɪʃn/|n.:校准；标定
candidate|/ˈkændɪdət/|n.:候选项；候选者
canonical|/kəˈnɒnɪkl/|adj.:规范的；经典的；标准形式的
capability|/ˌkeɪpəˈbɪləti/|n.:能力；性能
capable|/ˈkeɪpəbl/|adj.:有能力的；能够的
capacity|/kəˈpæsəti/|n.:容量；表达能力；产能
caption|/ˈkæpʃn/|n.:图注；标题；字幕
capture|/ˈkæptʃə(r)/|v.:捕获；采集；刻画;n.:捕获
cardinality|/ˌkɑːdɪˈnæləti/|n.:基数；势
cascade|/kæˈskeɪd/|n.:级联;v.:级联传递
category|/ˈkætəɡəri/|n.:类别；范畴
causal|/ˈkɔːzl/|adj.:因果的
causality|/kɔːˈzæləti/|n.:因果关系
cause|/kɔːz/|n.:原因;v.:导致；引起
caveat|/ˈkæviæt/|n.:注意事项；局限说明；警告
ceiling|/ˈsiːlɪŋ/|n.:上限；上取整
cell|/sel/|n.:单元；细胞；网格单元
center|/ˈsentə(r)/|n.:中心;v.:居中；中心化
central|/ˈsentrəl/|adj.:核心的；中心的
certain|/ˈsɜːtn/|adj.:特定的；确定的
certainty|/ˈsɜːtnti/|n.:确定性
chain|/tʃeɪn/|n.:链；链条;v.:串联
challenge|/ˈtʃælɪndʒ/|n.:挑战；难题;v.:质疑；挑战
channel|/ˈtʃænl/|n.:通道；信道
chaos|/ˈkeɪɒs/|n.:混沌；混乱
character|/ˈkærəktə(r)/|n.:字符；特征；性质
characteristic|/ˌkærəktəˈrɪstɪk/|n.:特征；特性;adj.:特有的
characterize|/ˈkærəktəraɪz/|v.:刻画；表征；描述
chart|/tʃɑːt/|n.:图表;v.:绘制
check|/tʃek/|v.:检查；核对;n.:校验
checkpoint|/ˈtʃekpɔɪnt/|n.:检查点；模型权重快照
choice|/tʃɔɪs/|n.:选择；选项
choose|/tʃuːz/|v.:选择；选取
chunk|/tʃʌŋk/|n.:分块；数据块;v.:分块
circuit|/ˈsɜːkɪt/|n.:电路；回路
circumstance|/ˈsɜːkəmstəns/|n.:情况；条件
circumvent|/ˌsɜːkəmˈvent/|v.:规避；绕开
citation|/saɪˈteɪʃn/|n.:引用；引文
cite|/saɪt/|v.:引用；引证
claim|/kleɪm/|n.:论断；主张;v.:声称；主张
clarify|/ˈklærəfaɪ/|v.:阐明；澄清
clarity|/ˈklærəti/|n.:清晰度；明晰
class|/klɑːs/|n.:类别；类
classical|/ˈklæsɪkl/|adj.:经典的；古典的
classification|/ˌklæsɪfɪˈkeɪʃn/|n.:分类
classifier|/ˈklæsɪfaɪə(r)/|n.:分类器
classify|/ˈklæsɪfaɪ/|v.:分类；归类
clean|/kliːn/|adj.:干净的；无噪的;v.:清洗；清理
clear|/klɪə(r)/|adj.:清晰的；明确的;v.:清除
clip|/klɪp/|v.:裁剪；截断（gradient clipping）;n.:片段
closed-form|/ˌkləʊzd ˈfɔːm/|adj.:闭式解的；解析解的
cluster|/ˈklʌstə(r)/|n.:簇；集群;v.:聚类
clustering|/ˈklʌstərɪŋ/|n.:聚类
coarse|/kɔːs/|adj.:粗粒度的；粗糙的
code|/kəʊd/|n.:代码；编码;v.:编码
coefficient|/ˌkəʊɪˈfɪʃnt/|n.:系数
cognitive|/ˈkɒɡnətɪv/|adj.:认知的
coherent|/kəʊˈhɪərənt/|adj.:相干的；连贯的；一致的
coherence|/kəʊˈhɪərəns/|n.:相干性；连贯性
coincide|/ˌkəʊɪnˈsaɪd/|v.:吻合；重合；同时发生
collaborative|/kəˈlæbərətɪv/|adj.:协同的；协作的
collapse|/kəˈlæps/|n.:坍缩；模式崩溃;v.:坍缩；折叠
collect|/kəˈlekt/|v.:收集；采集
collection|/kəˈlekʃn/|n.:集合；数据集；收集
collective|/kəˈlektɪv/|adj.:集体的；整体的
collision|/kəˈlɪʒn/|n.:碰撞；哈希冲突
color|/ˈkʌlə(r)/|n.:颜色；色彩
column|/ˈkɒləm/|n.:列；栏
combination|/ˌkɒmbɪˈneɪʃn/|n.:组合；结合
combine|/kəmˈbaɪn/|v.:结合；合并
commit|/kəˈmɪt/|v.:提交；投入;n.:提交记录
common|/ˈkɒmən/|adj.:常见的；共同的
communicate|/kəˈmjuːnɪkeɪt/|v.:通信；传达
communication|/kəˌmjuːnɪˈkeɪʃn/|n.:通信；交流
community|/kəˈmjuːnəti/|n.:社区；学界；社团
compact|/kəmˈpækt/|adj.:紧凑的；紧致的
comparable|/ˈkɒmpərəbl/|adj.:可比的；相当的
comparative|/kəmˈpærətɪv/|adj.:比较的；对比的
compare|/kəmˈpeə(r)/|v.:比较；对比
comparison|/kəmˈpærɪsn/|n.:比较；对比
compatible|/kəmˈpætəbl/|adj.:兼容的；相容的
compelling|/kəmˈpelɪŋ/|adj.:令人信服的；引人注目的
compensate|/ˈkɒmpenseɪt/|v.:补偿；抵消
compete|/kəmˈpiːt/|v.:竞争；比拼
competitive|/kəmˈpetətɪv/|adj.:有竞争力的；媲美顶尖的
compile|/kəmˈpaɪl/|v.:编译；汇编
compiler|/kəmˈpaɪlə(r)/|n.:编译器；编纂者
complement|/ˈkɒmplɪment/|v.:补充；互补;n.:补集；补充物
complementary|/ˌkɒmplɪˈmentri/|adj.:互补的
complete|/kəmˈpliːt/|adj.:完整的；完备的;v.:完成
completeness|/kəmˈpliːtnəs/|n.:完备性；完整性
complex|/ˈkɒmpleks/|adj.:复杂的；复数的
complexity|/kəmˈpleksəti/|n.:复杂度；复杂性
compliant|/kəmˈplaɪənt/|adj.:符合规范的；合规的
complicate|/ˈkɒmplɪkeɪt/|v.:使复杂化
component|/kəmˈpəʊnənt/|n.:组件；分量；成分
compose|/kəmˈpəʊz/|v.:组成；复合
composite|/ˈkɒmpəzɪt/|adj.:复合的;n.:复合物
composition|/ˌkɒmpəˈzɪʃn/|n.:组合；构成；复合
comprehensive|/ˌkɒmprɪˈhensɪv/|adj.:全面的；综合的
compress|/kəmˈpres/|v.:压缩
compression|/kəmˈpreʃn/|n.:压缩
compromise|/ˈkɒmprəmaɪz/|v.:折中；损害;n.:妥协；折中
computation|/ˌkɒmpjuˈteɪʃn/|n.:计算
computational|/ˌkɒmpjuˈteɪʃənl/|adj.:计算的；计算上的
compute|/kəmˈpjuːt/|v.:计算;n.:算力
concatenate|/kɒnˈkætəneɪt/|v.:拼接；连接
concatenation|/kɒnˌkætəˈneɪʃn/|n.:拼接；串联
conceal|/kənˈsiːl/|v.:隐藏；掩盖
concentrate|/ˈkɒnsntreɪt/|v.:集中；聚焦
concept|/ˈkɒnsept/|n.:概念；观念
conceptual|/kənˈseptʃuəl/|adj.:概念上的
concern|/kənˈsɜːn/|n.:关注点；顾虑;v.:涉及；关系到
concise|/kənˈsaɪs/|adj.:简洁的；简明的
conclude|/kənˈkluːd/|v.:得出结论；总结
conclusion|/kənˈkluːʒn/|n.:结论
concrete|/ˈkɒŋkriːt/|adj.:具体的；实在的
concurrent|/kənˈkʌrənt/|adj.:并发的；同时发生的
condition|/kənˈdɪʃn/|n.:条件；工况;v.:以…为条件
conditional|/kənˈdɪʃənl/|adj.:条件的；条件概率的
conduct|/kənˈdʌkt/|v.:进行；实施；传导
confidence|/ˈkɒnfɪdəns/|n.:置信度；信心
confident|/ˈkɒnfɪdənt/|adj.:高置信度的；确信的
configuration|/kənˌfɪɡəˈreɪʃn/|n.:配置；构型
configure|/kənˈfɪɡə(r)/|v.:配置；设定
confine|/kənˈfaɪn/|v.:限制；局限于
confirm|/kənˈfɜːm/|v.:证实；确认
conflict|/ˈkɒnflɪkt/|n.:冲突；矛盾;v.:冲突
conform|/kənˈfɔːm/|v.:符合；遵从
confound|/kənˈfaʊnd/|v.:混淆；干扰（混杂因素）
confusion|/kənˈfjuːʒn/|n.:混淆（如混淆矩阵）
conjecture|/kənˈdʒektʃə(r)/|n.:猜想；推测
conjugate|/ˈkɒndʒʊɡət/|adj.:共轭的;n.:共轭物
connect|/kəˈnekt/|v.:连接；关联
connection|/kəˈnekʃn/|n.:连接；残差连接；关联
consecutive|/kənˈsekjətɪv/|adj.:连续的；相继的
consensus|/kənˈsensəs/|n.:共识；一致性
consequence|/ˈkɒnsɪkwəns/|n.:结果；推论；影响
consequently|/ˈkɒnsɪkwəntli/|adv.:因此；从而
conservative|/kənˈsɜːvətɪv/|adj.:保守的；稳健的
consider|/kənˈsɪdə(r)/|v.:考虑；考察；认为
considerable|/kənˈsɪdərəbl/|adj.:相当大的；显著的
consist|/kənˈsɪst/|v.:由…组成；在于
consistency|/kənˈsɪstənsi/|n.:一致性；相容性
consistent|/kənˈsɪstənt/|adj.:一致的；稳定的
consolidate|/kənˈsɒlɪdeɪt/|v.:整合；巩固
constant|/ˈkɒnstənt/|adj.:恒定的；常数的;n.:常数；常量
constitute|/ˈkɒnstɪtjuːt/|v.:构成；组成
constrain|/kənˈstreɪn/|v.:约束；限制
constraint|/kənˈstreɪnt/|n.:约束；限制条件
construct|/kənˈstrʌkt/|v.:构造；构建
construction|/kənˈstrʌkʃn/|n.:构造；构建
consume|/kənˈsjuːm/|v.:消耗；耗用
consumption|/kənˈsʌmpʃn/|n.:消耗；功耗
contain|/kənˈteɪn/|v.:包含；容纳
contaminate|/kənˈtæmɪneɪt/|v.:污染；掺杂噪声
content|/ˈkɒntent/|n.:内容；含量
context|/ˈkɒntekst/|n.:上下文；语境；背景
contextual|/kənˈtekstʃuəl/|adj.:上下文相关的；语境的
contiguous|/kənˈtɪɡjuəs/|adj.:连续的；邻接的
continual|/kənˈtɪnjuəl/|adj.:持续的（如持续学习）
continue|/kənˈtɪnjuː/|v.:继续；延续
continuity|/ˌkɒntɪˈnjuːəti/|n.:连续性
continuous|/kənˈtɪnjuəs/|adj.:连续的
contour|/ˈkɒntʊə(r)/|n.:轮廓；等高线
contract|/ˈkɒntrækt/|v.:收缩；缩并;n.:契约
contradict|/ˌkɒntrəˈdɪkt/|v.:与…矛盾；反驳
contrary|/ˈkɒntrəri/|adj.:相反的;n.:相反情况
contrast|/ˈkɒntrɑːst/|n.:对比；对比度;v.:对比
contrastive|/kənˈtrɑːstɪv/|adj.:对比的（如对比学习）
contribute|/kənˈtrɪbjuːt/|v.:贡献；促成
contribution|/ˌkɒntrɪˈbjuːʃn/|n.:贡献；作用
control|/kənˈtrəʊl/|v.:控制;n.:控制；对照组
controller|/kənˈtrəʊlə(r)/|n.:控制器；控制装置
controversial|/ˌkɒntrəˈvɜːʃl/|adj.:有争议的
convention|/kənˈvenʃn/|n.:惯例；约定；记号法
conventional|/kənˈvenʃənl/|adj.:传统的；常规的
converge|/kənˈvɜːdʒ/|v.:收敛；汇合
convergence|/kənˈvɜːdʒəns/|n.:收敛；收敛性
convergent|/kənˈvɜːdʒənt/|adj.:收敛的
converse|/ˈkɒnvɜːs/|n.:逆命题；相反;adj.:相反的
convert|/kənˈvɜːt/|v.:转换；转化
convex|/ˈkɒnveks/|adj.:凸的（如凸优化）
convey|/kənˈveɪ/|v.:传达；传递
convolution|/ˌkɒnvəˈluːʃn/|n.:卷积
convolutional|/ˌkɒnvəˈluːʃənl/|adj.:卷积的
coordinate|/kəʊˈɔːdɪnət/|n.:坐标;v.:协调；协同
cope|/kəʊp/|v.:应对；处理
core|/kɔː(r)/|n.:核心；内核;adj.:核心的
corollary|/kəˈrɒləri/|n.:推论
corpus|/ˈkɔːpəs/|n.:语料库
correct|/kəˈrekt/|adj.:正确的;v.:修正；校正
correction|/kəˈrekʃn/|n.:校正；修正
correlate|/ˈkɒrəleɪt/|v.:相关；关联
correlation|/ˌkɒrəˈleɪʃn/|n.:相关性；相关系数
correspond|/ˌkɒrəˈspɒnd/|v.:对应；相符
correspondence|/ˌkɒrəˈspɒndəns/|n.:对应关系；一致性
corrupt|/kəˈrʌpt/|v.:损坏；加噪污染;adj.:损坏的
corruption|/kəˈrʌpʃn/|n.:损坏；噪声破坏
cost|/kɒst/|n.:代价；成本；损失;v.:耗费
costly|/ˈkɒstli/|adj.:高昂的；计算开销大的
count|/kaʊnt/|v.:计数；重要;n.:计数；数量
counteract|/ˌkaʊntərˈækt/|v.:抵消；对抗
counterintuitive|/ˌkaʊntərɪnˈtjuːɪtɪv/|adj.:反直觉的
counterpart|/ˈkaʊntəpɑːt/|n.:对应物；对照方法
couple|/ˈkʌpl/|v.:耦合；结合;n.:一对
coupled|/ˈkʌpld/|adj.:耦合的
covariance|/kəʊˈveəriəns/|n.:协方差
cover|/ˈkʌvə(r)/|v.:覆盖；涵盖;n.:覆盖
coverage|/ˈkʌvərɪdʒ/|n.:覆盖率；覆盖范围
craft|/krɑːft/|v.:精心设计；构造
create|/kriˈeɪt/|v.:创建；生成
credential|/krəˈdenʃl/|n.:凭证；密钥
criterion|/kraɪˈtɪəriən/|n.:准则；判据；损失准则
critical|/ˈkrɪtɪkl/|adj.:关键的；临界的；批判性的
crop|/krɒp/|v.:裁剪;n.:裁剪区域
cross-entropy|/ˌkrɒs ˈentrəpi/|n.:交叉熵
crucial|/ˈkruːʃl/|adj.:至关重要的；关键的
cue|/kjuː/|n.:线索；提示信号
culminate|/ˈkʌlmɪneɪt/|v.:达到顶峰；最终形成
cumulative|/ˈkjuːmjələtɪv/|adj.:累积的
curate|/kjʊəˈreɪt/|v.:策展；精选清洗（数据集）
current|/ˈkʌrənt/|adj.:当前的;n.:电流；水流
curvature|/ˈkɜːvətʃə(r)/|n.:曲率
curve|/kɜːv/|n.:曲线;v.:弯曲
custom|/ˈkʌstəm/|adj.:自定义的；定制的
customize|/ˈkʌstəmaɪz/|v.:自定义；定制
cutoff|/ˈkʌtɒf/|n.:截断值；截止频率
cycle|/ˈsaɪkl/|n.:周期；循环
damage|/ˈdæmɪdʒ/|n.:损伤；破坏;v.:损坏
damping|/ˈdæmpɪŋ/|n.:阻尼；衰减
data|/ˈdeɪtə/|n.:数据；资料
dataset|/ˈdeɪtəset/|n.:数据集
debug|/ˌdiːˈbʌɡ/|v.:调试；排查错误
debugger|/ˌdiːˈbʌɡə(r)/|n.:调试器
debugging|/ˌdiːˈbʌɡɪŋ/|n.:调试；排错
decentralized|/ˌdiːˈsentrəlaɪzd/|adj.:去中心化的；分布式的
decide|/dɪˈsaɪd/|v.:决定；判定
decision|/dɪˈsɪʒn/|n.:决策；判定
decode|/ˌdiːˈkəʊd/|v.:解码
decoder|/ˌdiːˈkəʊdə(r)/|n.:解码器
decompose|/ˌdiːkəmˈpəʊz/|v.:分解
decomposition|/ˌdiːkɒmpəˈzɪʃn/|n.:分解
deconvolve|/ˌdiːkənˈvɒlv/|v.:反卷积；解卷积
decouple|/ˌdiːˈkʌpl/|v.:解耦；分离
decrease|/dɪˈkriːs/|v.:减少；降低;n.:下降
dedicate|/ˈdedɪkeɪt/|v.:专门用于；致力于
deduce|/dɪˈdjuːs/|v.:推演；推断
deep|/diːp/|adj.:深度的；深层的
default|/dɪˈfɔːlt/|n.:默认值;adj.:默认的
defect|/ˈdiːfekt/|n.:缺陷；瑕疵
defense|/dɪˈfens/|n.:防御；防护
defer|/dɪˈfɜː(r)/|v.:推迟；延迟执行
deficiency|/dɪˈfɪʃnsi/|n.:缺陷；不足
define|/dɪˈfaɪn/|v.:定义；界定
definite|/ˈdefɪnət/|adj.:明确的；定（如正定矩阵）
definition|/ˌdefɪˈnɪʃn/|n.:定义；清晰度
deform|/dɪˈfɔːm/|v.:形变；变形
deformable|/dɪˈfɔːməbl/|adj.:可变形的
deformation|/ˌdiːfɔːˈmeɪʃn/|n.:形变；变形
degeneracy|/dɪˈdʒenərəsi/|n.:简并；退化
degenerate|/dɪˈdʒenərət/|adj.:退化的；简并的;v.:退化
degradation|/ˌdeɡrəˈdeɪʃn/|n.:退化；降质；性能下降
degrade|/dɪˈɡreɪd/|v.:退化；降低；恶化
degree|/dɪˈɡriː/|n.:度；程度；阶数
delay|/dɪˈleɪ/|n.:延迟；时延;v.:推迟
deliberate|/dɪˈlɪbərət/|adj.:刻意的；深思熟虑的
delicate|/ˈdelɪkət/|adj.:精细的；微妙的
delineate|/dɪˈlɪnieɪt/|v.:勾勒；界定；阐述
deliver|/dɪˈlɪvə(r)/|v.:提供；交付；产生
demand|/dɪˈmɑːnd/|n.:需求；要求;v.:要求
demonstrate|/ˈdemənstreɪt/|v.:证明；展示；演示
denoise|/ˌdiːˈnɔɪz/|v.:去噪
denoising|/ˌdiːˈnɔɪzɪŋ/|n.:去噪;adj.:去噪的
denote|/dɪˈnəʊt/|v.:表示；记作
dense|/dens/|adj.:稠密的；密集的；全连接的
density|/ˈdensəti/|n.:密度；概率密度
depart|/dɪˈpɑːt/|v.:偏离；背离；出发
depend|/dɪˈpend/|v.:取决于；依赖
dependence|/dɪˈpendəns/|n.:依赖性；相关性
dependency|/dɪˈpendənsi/|n.:依赖项；依赖关系
dependent|/dɪˈpendənt/|adj.:依赖的；相关的
depict|/dɪˈpɪkt/|v.:描绘；展示
deploy|/dɪˈplɔɪ/|v.:部署；应用
deployment|/dɪˈplɔɪmənt/|n.:部署
depth|/depθ/|n.:深度
derivation|/ˌderɪˈveɪʃn/|n.:推导；导出
derivative|/dɪˈrɪvətɪv/|n.:导数；偏导数;adj.:派生的
derive|/dɪˈraɪv/|v.:推导；得出；源于
descent|/dɪˈsent/|n.:下降（如梯度下降）
describe|/dɪˈskraɪb/|v.:描述；刻画
description|/dɪˈskrɪpʃn/|n.:描述；说明
design|/dɪˈzaɪn/|v.:设计;n.:设计；方案
designate|/ˈdezɪɡneɪt/|v.:指定；标明
desirable|/dɪˈzaɪərəbl/|adj.:理想的；可取的
desire|/dɪˈzaɪə(r)/|v.:期望;n.:愿望
despite|/dɪˈspaɪt/|prep.:尽管
detail|/ˈdiːteɪl/|n.:细节；详情;v.:详细说明
detect|/dɪˈtekt/|v.:检测；探测；发现
detection|/dɪˈtekʃn/|n.:检测；探测
detector|/dɪˈtektə(r)/|n.:检测器；探测器
deteriorate|/dɪˈtɪəriəreɪt/|v.:恶化；退化
determinant|/dɪˈtɜːmɪnənt/|n.:行列式；决定因素
determine|/dɪˈtɜːmɪn/|v.:确定；决定；测定
deterministic|/dɪˌtɜːmɪˈnɪstɪk/|adj.:确定性的
detrimental|/ˌdetrɪˈmentl/|adj.:有害的；不利的
develop|/dɪˈveləp/|v.:开发；发展；推导
developer|/dɪˈveləpə(r)/|n.:开发者；开发人员
development|/dɪˈveləpmənt/|n.:发展；开发
deviate|/ˈdiːvieɪt/|v.:偏离；偏差
deviation|/ˌdiːviˈeɪʃn/|n.:偏差；标准差
device|/dɪˈvaɪs/|n.:设备；器件
devise|/dɪˈvaɪz/|v.:设计；发明；想出
devote|/dɪˈvəʊt/|v.:致力于；投入
diagnose|/ˈdaɪəɡnəʊz/|v.:诊断
diagnosis|/ˌdaɪəɡˈnəʊsɪs/|n.:诊断
diagonal|/daɪˈæɡənl/|adj.:对角的;n.:对角线
diagram|/ˈdaɪəɡræm/|n.:示意图；框图；图表
dictate|/dɪkˈteɪt/|v.:决定；支配
dictionary|/ˈdɪkʃənri/|n.:字典；词典；稀疏字典
differ|/ˈdɪfə(r)/|v.:不同；有差异
difference|/ˈdɪfrəns/|n.:差异；差分；差值
different|/ˈdɪfrənt/|adj.:不同的
differentiable|/ˌdɪfəˈrenʃiəbl/|adj.:可微的；可导的
differential|/ˌdɪfəˈrenʃl/|adj.:微分的；差分的;n.:微分
differentiate|/ˌdɪfəˈrenʃieɪt/|v.:求导；区分
difficult|/ˈdɪfɪkəlt/|adj.:困难的
difficulty|/ˈdɪfɪkəlti/|n.:困难；难点
diffraction|/dɪˈfrækʃn/|n.:衍射
diffuse|/dɪˈfjuːz/|v.:扩散；漫射;adj.:漫射的
diffusion|/dɪˈfjuːʒn/|n.:扩散；扩散模型
digit|/ˈdɪdʒɪt/|n.:数字；数位
digital|/ˈdɪdʒɪtl/|adj.:数字的；数码的
dilate|/daɪˈleɪt/|v.:膨胀；扩张（如空洞卷积）
dimension|/daɪˈmenʃn/|n.:维度；尺寸；量纲
dimensional|/daɪˈmenʃənl/|adj.:维度的
dimensionality|/daɪˌmenʃəˈnæləti/|n.:维数；维度
diminish|/dɪˈmɪnɪʃ/|v.:减小；削弱；递减
direct|/dəˈrekt/|adj.:直接的;v.:引导；指向
direction|/dəˈrekʃn/|n.:方向；趋势
directly|/dəˈrektli/|adv.:直接地
directory|/dəˈrektəri/|n.:目录；名录
discard|/dɪˈskɑːd/|v.:丢弃；舍弃
discern|/dɪˈsɜːn/|v.:辨别；识别
discipline|/ˈdɪsəplɪn/|n.:学科；准则
disclose|/dɪsˈkləʊz/|v.:披露；揭示
discover|/dɪˈskʌvə(r)/|v.:发现
discovery|/dɪˈskʌvəri/|n.:发现
discrepancy|/dɪˈskrepənsi/|n.:差异；不一致；偏差
discrete|/dɪˈskriːt/|adj.:离散的
discretize|/ˈdɪskrɪtaɪz/|v.:离散化
discriminate|/dɪˈskrɪmɪneɪt/|v.:判别；区分
discriminative|/dɪˈskrɪmɪnətɪv/|adj.:判别式的；有区分度的
discuss|/dɪˈskʌs/|v.:讨论；论述
discussion|/dɪˈskʌʃn/|n.:讨论
disentangle|/ˌdɪsɪnˈtæŋɡl/|v.:解纠缠；分离表征
disjoint|/dɪsˈdʒɔɪnt/|adj.:不相交的；互斥的
dismiss|/dɪsˈmɪs/|v.:排除；忽略；驳回
disorder|/dɪsˈɔːdə(r)/|n.:无序；紊乱
disparity|/dɪˈspærəti/|n.:视差；差异；悬殊
dispatch|/dɪˈspætʃ/|v.:分发；调度
dispersion|/dɪˈspɜːʃn/|n.:色散；离散度；弥散
displacement|/dɪsˈpleɪsmənt/|n.:位移
display|/dɪˈspleɪ/|v.:显示；展示;n.:显示器；展示
disproportionate|/ˌdɪsprəˈpɔːʃənət/|adj.:不成比例的
disrupt|/dɪsˈrʌpt/|v.:打乱；中断；颠覆
dissipate|/ˈdɪsɪpeɪt/|v.:耗散；消散
distance|/ˈdɪstəns/|n.:距离
distinct|/dɪˈstɪŋkt/|adj.:截然不同的；独特的；清晰的
distinction|/dɪˈstɪŋkʃn/|n.:区别；差别
distinctive|/dɪˈstɪŋktɪv/|adj.:独特的；有特色的
distinguish|/dɪˈstɪŋɡwɪʃ/|v.:区分；辨别
distill|/dɪˈstɪl/|v.:蒸馏（知识蒸馏）；提炼
distillation|/ˌdɪstɪˈleɪʃn/|n.:蒸馏；提炼
distort|/dɪˈstɔːt/|v.:扭曲；失真；畸变
distortion|/dɪˈstɔːʃn/|n.:失真；畸变
distribute|/dɪˈstrɪbjuːt/|v.:分布；分发
distributed|/dɪˈstrɪbjuːtɪd/|adj.:分布式的；分布的
distribution|/ˌdɪstrɪˈbjuːʃn/|n.:分布；概率分布
divergence|/daɪˈvɜːdʒəns/|n.:散度（如 KL 散度）；发散
diverse|/daɪˈvɜːs/|adj.:多样的；多种多样的
diversity|/daɪˈvɜːsəti/|n.:多样性
divide|/dɪˈvaɪd/|v.:划分；除以；分割
domain|/dəˈmeɪn/|n.:域；领域；定义域
dominant|/ˈdɒmɪnənt/|adj.:主导的；占优的
dominate|/ˈdɒmɪneɪt/|v.:主导；支配；占优
downstream|/ˌdaʊnˈstriːm/|adj.:下游的（如下游任务）
draft|/drɑːft/|n.:草稿；初稿;v.:起草
dramatic|/drəˈmætɪk/|adj.:显著的；剧烈的
drastic|/ˈdræstɪk/|adj.:急剧的；大幅度的
draw|/drɔː/|v.:得出；绘制；采样
drawback|/ˈdrɔːbæk/|n.:缺点；局限
drive|/draɪv/|v.:驱动；推动
drop|/drɒp/|v.:下降；丢弃;n.:下降
dropout|/ˈdrɒpaʊt/|n.:随机失活（Dropout）
dual|/ˈdjuːəl/|adj.:对偶的；双重的
duality|/djuːˈæləti/|n.:对偶性；二象性
due|/djuː/|adj.:由于（due to）；应有的
duration|/djuˈreɪʃn/|n.:持续时间；时长
dynamic|/daɪˈnæmɪk/|adj.:动态的
dynamics|/daɪˈnæmɪks/|n.:动力学；动态特性
edge|/edʒ/|n.:边缘；图的边
edit|/ˈedɪt/|v.:编辑；修改
effect|/ɪˈfekt/|n.:效果；效应；影响
effective|/ɪˈfektɪv/|adj.:有效的；等效的
effectiveness|/ɪˈfektɪvnəs/|n.:有效性
efficiency|/ɪˈfɪʃnsi/|n.:效率
efficient|/ɪˈfɪʃnt/|adj.:高效的
effort|/ˈefət/|n.:工作；努力；开销
eigenvalue|/ˈaɪɡənˌvæljuː/|n.:特征值；本征值
eigenvector|/ˈaɪɡənˌvektə(r)/|n.:特征向量；本征向量
elaborate|/ɪˈlæbərət/|v.:详述；阐明;adj.:精细复杂的
elastic|/ɪˈlæstɪk/|adj.:弹性的
element|/ˈelɪmənt/|n.:元素；元件；要素
eliminate|/ɪˈlɪmɪneɪt/|v.:消除；剔除
elucidate|/ɪˈluːsɪdeɪt/|v.:阐明；解释清楚
embed|/ɪmˈbed/|v.:嵌入
embedding|/ɪmˈbedɪŋ/|n.:嵌入；向量表征
emerge|/ɪˈmɜːdʒ/|v.:涌现；出现
emergence|/ɪˈmɜːdʒəns/|n.:涌现；出现
emergent|/ɪˈmɜːdʒənt/|adj.:涌现的；新兴的
emit|/ɪˈmɪt/|v.:发射；发出
emphasis|/ˈemfəsɪs/|n.:强调；重点
emphasize|/ˈemfəsaɪz/|v.:强调；着重
empirical|/ɪmˈpɪrɪkl/|adj.:经验的；实证的；实验的
empirically|/ɪmˈpɪrɪkli/|adv.:实验上；经验上
employ|/ɪmˈplɔɪ/|v.:采用；使用
enable|/ɪˈneɪbl/|v.:使能够；启用；赋能
encapsulate|/ɪnˈkæpsjuleɪt/|v.:封装；概括
encode|/ɪnˈkəʊd/|v.:编码
encoder|/ɪnˈkəʊdə(r)/|n.:编码器
encompass|/ɪnˈkʌmpəs/|v.:涵盖；包含
encounter|/ɪnˈkaʊntə(r)/|v.:遇到；遭遇
encourage|/ɪnˈkʌrɪdʒ/|v.:促使；鼓励
end-to-end|/ˌend tu ˈend/|adj.:端到端的
endow|/ɪnˈdaʊ/|v.:赋予
energy|/ˈenədʒi/|n.:能量；能量函数
enforce|/ɪnˈfɔːs/|v.:强制执行；施加约束
engage|/ɪnˈɡeɪdʒ/|v.:参与；调用
engine|/ˈendʒɪn/|n.:引擎
engineer|/ˌendʒɪˈnɪə(r)/|v.:设计；构造特征;n.:工程师
enhance|/ɪnˈhɑːns/|v.:增强；提升
enhancement|/ɪnˈhɑːnsmənt/|n.:增强；改进
enormous|/ɪˈnɔːməs/|adj.:巨大的；庞大的
enrich|/ɪnˈrɪtʃ/|v.:丰富；充实
ensemble|/ɒnˈsɒmbl/|n.:集成；系综
ensure|/ɪnˈʃʊə(r)/|v.:确保；保证
entail|/ɪnˈteɪl/|v.:意味着；需要；蕴含
entanglement|/ɪnˈtæŋɡlmənt/|n.:纠缠
entire|/ɪnˈtaɪə(r)/|adj.:整个的；全部的
entity|/ˈentəti/|n.:实体
entropy|/ˈentrəpi/|n.:熵
entry|/ˈentri/|n.:条目；矩阵元；入口
enumerate|/ɪˈnjuːməreɪt/|v.:枚举；列举
environment|/ɪnˈvaɪrənmənt/|n.:环境
epoch|/ˈiːpɒk/|n.:训练轮次（Epoch）；时期
equal|/ˈiːkwəl/|adj.:相等的;v.:等于
equality|/iˈkwɒləti/|n.:等式；相等
equation|/ɪˈkweɪʒn/|n.:方程；等式
equilibrium|/ˌiːkwɪˈlɪbriəm/|n.:平衡；均衡态
equip|/ɪˈkwɪp/|v.:配备；赋予
equivalent|/ɪˈkwɪvələnt/|adj.:等价的；等效的
equivariant|/ˌiːkwɪˈveəriənt/|adj.:等变的
erase|/ɪˈreɪz/|v.:擦除；抹去
erroneous|/ɪˈrəʊniəs/|adj.:错误的；有偏差的
error|/ˈerə(r)/|n.:误差；错误
establish|/ɪˈstæblɪʃ/|v.:建立；确立；证明
estimate|/ˈestɪmət/|v.:估计；估算;n.:估计值
estimation|/ˌestɪˈmeɪʃn/|n.:估计；估算
estimator|/ˈestɪmeɪtə(r)/|n.:估计量；估计器
evaluate|/ɪˈvæljueɪt/|v.:评估；求值
evaluation|/ɪˌvæljuˈeɪʃn/|n.:评估；评测；求值
even|/ˈiːvn/|adv.:甚至;adj.:偶数的；均匀的
event|/ɪˈvent/|n.:事件
eventually|/ɪˈventʃuəli/|adv.:最终
evidence|/ˈevɪdəns/|n.:证据；依据；边缘似然
evident|/ˈevɪdənt/|adj.:明显的；显著的
evolution|/ˌiːvəˈluːʃn/|n.:演化；演进
evolve|/ɪˈvɒlv/|v.:演化；演进
exact|/ɪɡˈzækt/|adj.:精确的；确切的
exacerbate|/ɪɡˈzæsəbeɪt/|v.:加剧；恶化
examine|/ɪɡˈzæmɪn/|v.:检验；考察；审查
example|/ɪɡˈzɑːmpl/|n.:示例；样本
exceed|/ɪkˈsiːd/|v.:超过；超出
excellent|/ˈeksələnt/|adj.:优异的；出色的
except|/ɪkˈsept/|prep.:除…之外
exception|/ɪkˈsepʃn/|n.:例外；异常
excessive|/ɪkˈsesɪv/|adj.:过度的；过多的
exchange|/ɪksˈtʃeɪndʒ/|v.:交换;n.:交换
excitation|/ˌeksaɪˈteɪʃn/|n.:激发；激励
exclude|/ɪkˈskluːd/|v.:排除；剔除
exclusive|/ɪkˈskluːsɪv/|adj.:排他的；独有的；互斥的
execute|/ˈeksɪkjuːt/|v.:执行；运行
execution|/ˌeksɪˈkjuːʃn/|n.:执行
exemplify|/ɪɡˈzemplɪfaɪ/|v.:例证；作为…的典范
exhibit|/ɪɡˈzɪbɪt/|v.:表现出；展现
exist|/ɪɡˈzɪst/|v.:存在
existence|/ɪɡˈzɪstəns/|n.:存在性；存在
existing|/ɪɡˈzɪstɪŋ/|adj.:现有的
expand|/ɪkˈspænd/|v.:展开；扩展；膨胀
expansion|/ɪkˈspænʃn/|n.:展开（如泰勒展开）；扩展
expect|/ɪkˈspekt/|v.:期望；预期
expectation|/ˌekspekˈteɪʃn/|n.:数学期望；预期
expense|/ɪkˈspens/|n.:代价；开销
expensive|/ɪkˈspensɪv/|adj.:昂贵的；计算开销大的
experience|/ɪkˈspɪəriəns/|n.:经验；体验;v.:经历
experiment|/ɪkˈsperɪmənt/|n.:实验;v.:进行实验
experimental|/ɪkˌsperɪˈmentl/|adj.:实验的
expert|/ˈekspɜːt/|n.:专家（如 MoE 混合专家）;adj.:专业的
explain|/ɪkˈspleɪn/|v.:解释；说明
explanation|/ˌekspləˈneɪʃn/|n.:解释；可解释性说明
explicit|/ɪkˈsplɪsɪt/|adj.:显式的；明确的
explicitly|/ɪkˈsplɪsɪtli/|adv.:显式地；明确地
exploit|/ɪkˈsplɔɪt/|v.:利用；开发
exploitation|/ˌeksplɔɪˈteɪʃn/|n.:利用（探索与利用）
exploration|/ˌekspləˈreɪʃn/|n.:探索
explore|/ɪkˈsplɔː(r)/|v.:探索；探究
exponential|/ˌekspəˈnenʃl/|adj.:指数的；指数级的
expose|/ɪkˈspəʊz/|v.:暴露；揭示
exposure|/ɪkˈspəʊʒə(r)/|n.:曝光；暴露
express|/ɪkˈspres/|v.:表示；表达
expression|/ɪkˈspreʃn/|n.:表达式；表达
expressive|/ɪkˈspresɪv/|adj.:富有表达能力的
extend|/ɪkˈstend/|v.:扩展；推广；延伸
extension|/ɪkˈstenʃn/|n.:扩展；推广；浏览器扩展
extensive|/ɪkˈstensɪv/|adj.:广泛的；大量的
extent|/ɪkˈstent/|n.:程度；范围
exterior|/ɪkˈstɪəriə(r)/|adj.:外部的;n.:外部
external|/ɪkˈstɜːnl/|adj.:外部的
extra|/ˈekstrə/|adj.:额外的
extract|/ɪkˈstrækt/|v.:提取；抽取;n.:摘录
extraction|/ɪkˈstrækʃn/|n.:提取；抽取
extrapolate|/ɪkˈstræpəleɪt/|v.:外推；推断
extrapolation|/ɪkˌstræpəˈleɪʃn/|n.:外推
extreme|/ɪkˈstriːm/|adj.:极端的；极值的
extremum|/ɪkˈstriːməm/|n.:极值
fabricate|/ˈfæbrɪkeɪt/|v.:制备；制造；伪造
facilitate|/fəˈsɪlɪteɪt/|v.:促进；便于；有助于
factor|/ˈfæktə(r)/|n.:因子；因素；系数;v.:分解因子
factorize|/ˈfæktəraɪz/|v.:因子分解；矩阵分解
fail|/feɪl/|v.:失败；失效
failure|/ˈfeɪljə(r)/|n.:失败；故障；失效案例
faithful|/ˈfeɪθfl/|adj.:忠实的；保真的
fallback|/ˈfɔːlbæk/|n.:回退机制；降级方案
false|/fɔːls/|adj.:假的；误判的（如假阳性）
family|/ˈfæməli/|n.:族（如函数族、模型族）
fast|/fɑːst/|adj.:快速的;adv.:快速地
favor|/ˈfeɪvə(r)/|v.:倾向于；有利于;n.:偏爱
favorable|/ˈfeɪvərəbl/|adj.:有利的；良好的
feasible|/ˈfiːzəbl/|adj.:可行的；可行域内的
feasibility|/ˌfiːzəˈbɪləti/|n.:可行性
feature|/ˈfiːtʃə(r)/|n.:特征；特性;v.:以…为特征
federated|/ˈfedəreɪtɪd/|adj.:联邦的（如联邦学习）
feed|/fiːd/|v.:输入；馈送
feedback|/ˈfiːdbæk/|n.:反馈
fidelity|/fɪˈdeləti/|n.:保真度；忠实度
field|/fiːld/|n.:场（如感受野、辐射场）；领域；域
figure|/ˈfɪɡə(r)/|n.:图；数值;v.:弄清；计算
file|/faɪl/|n.:文件
fill|/fɪl/|v.:填充；填补
filter|/ˈfɪltə(r)/|n.:滤波器；卷积核；过滤器;v.:滤波；过滤
final|/ˈfaɪnl/|adj.:最终的
find|/faɪnd/|v.:发现；求解出
finding|/ˈfaɪndɪŋ/|n.:研究发现；结论
fine|/faɪn/|adj.:细粒度的；精细的
fine-grained|/ˌfaɪn ˈɡreɪnd/|adj.:细粒度的
fine-tune|/ˌfaɪn ˈtjuːn/|v.:微调（模型）
finite|/ˈfaɪnaɪt/|adj.:有限的（如有限元）
first-order|/ˌfɜːst ˈɔːdə(r)/|adj.:一阶的
fit|/fɪt/|v.:拟合；适应;n.:拟合度;adj.:合适的
fix|/fɪks/|v.:固定；修复
fixed|/fɪkst/|adj.:固定的；不动点的（fixed point）
flaw|/flɔː/|n.:缺陷；漏洞
flexible|/ˈfleksəbl/|adj.:灵活的；柔性的
fluctuate|/ˈflʌktʃueɪt/|v.:波动；起伏
fluctuation|/ˌflʌktʃuˈeɪʃn/|n.:波动；涨落
flow|/fləʊ/|n.:流（如光流、归一化流）;v.:流动
focus|/ˈfəʊkəs/|v.:聚焦；关注;n.:焦点；重点
fold|/fəʊld/|n.:折（如交叉验证折数）;v.:折叠
follow|/ˈfɒləʊ/|v.:遵循；跟随；由此推出
force|/fɔːs/|n.:力;v.:迫使；强制
forecast|/ˈfɔːkɑːst/|v.:预测;n.:预测
foreground|/ˈfɔːɡraʊnd/|n.:前景
form|/fɔːm/|n.:形式；形态；表单;v.:形成；构成
formal|/ˈfɔːml/|adj.:形式化的；正式的
formalize|/ˈfɔːməlaɪz/|v.:形式化；严格定义
format|/ˈfɔːmæt/|n.:格式;v.:格式化
formula|/ˈfɔːmjələ/|n.:公式；式子
formulate|/ˈfɔːmjuleɪt/|v.:表述；建模；将…形式化
formulation|/ˌfɔːmjuˈleɪʃn/|n.:数学表述；建模形式
forward|/ˈfɔːwəd/|adj.:前向的；正向的;adv.:向前
foundation|/faʊnˈdeɪʃn/|n.:基础；基座（如基座模型）
Fourier|/ˈfʊərieɪ/|n.:傅里叶（如傅里叶变换）
fraction|/ˈfrækʃn/|n.:比例；分数；小部分
fragment|/ˈfræɡmənt/|n.:片段；碎片
frame|/freɪm/|n.:帧；框架；坐标系;v.:构建；表述
framework|/ˈfreɪmwɜːk/|n.:框架；体系
free|/friː/|adj.:自由的；无…的（如无梯度）
freedom|/ˈfriːdəm/|n.:自由度（degrees of freedom）
frequency|/ˈfriːkwənsi/|n.:频率；频域
frequent|/ˈfriːkwənt/|adj.:频繁的；常见的
frontier|/ˈfrʌntɪə(r)/|n.:前沿；边界
fulfill|/fʊlˈfɪl/|v.:满足；履行；实现
full|/fʊl/|adj.:完整的；全量的
function|/ˈfʌŋkʃn/|n.:函数；功能;v.:起作用
functional|/ˈfʌŋkʃənl/|n.:泛函;adj.:功能的；函数的
fundamental|/ˌfʌndəˈmentl/|adj.:基础的；根本的
further|/ˈfɜːðə(r)/|adv.:进一步地;adj.:进一步的
furthermore|/ˌfɜːðəˈmɔː(r)/|adv.:此外；而且
fuse|/fjuːz/|v.:融合
fusion|/ˈfjuːʒn/|n.:融合
future|/ˈfjuːtʃə(r)/|n.:未来;adj.:未来的
gain|/ɡeɪn/|n.:增益；提升；收益;v.:获得
gap|/ɡæp/|n.:差距；空白；域鸿沟（domain gap）
gate|/ɡeɪt/|n.:门控；逻辑门;v.:门控调节
gather|/ˈɡæðə(r)/|v.:收集；汇聚
Gaussian|/ˈɡaʊsiən/|adj.:高斯的；正态分布的
general|/ˈdʒenrəl/|adj.:通用的；一般的
generalization|/ˌdʒenrəlaɪˈzeɪʃn/|n.:泛化；泛化能力；推广
generalize|/ˈdʒenrəlaɪz/|v.:泛化；推广
generate|/ˈdʒenəreɪt/|v.:生成；产生
generation|/ˌdʒenəˈreɪʃn/|n.:生成；代
generative|/ˈdʒenərətɪv/|adj.:生成式的
generator|/ˈdʒenəreɪtə(r)/|n.:生成器
generic|/dʒəˈnerɪk/|adj.:通用的；泛型的
genuine|/ˈdʒenjuɪn/|adj.:真实的；真正的
geometric|/ˌdʒiːəˈmetrɪk/|adj.:几何的
geometry|/dʒiˈɒmətri/|n.:几何结构；几何学
give|/ɡɪv/|v.:给定；给出
global|/ˈɡləʊbl/|adj.:全局的；全球的
glossary|/ˈɡlɒsəri/|n.:术语表；词汇表
goal|/ɡəʊl/|n.:目标
good|/ɡʊd/|adj.:良好的；有效的
govern|/ˈɡʌvn/|v.:支配；控制（如控制方程）
graceful|/ˈɡreɪsfl/|adj.:优雅的；平滑降级的
grade|/ɡreɪd/|n.:等级;v.:分级；评分
gradient|/ˈɡreɪdiənt/|n.:梯度
gradual|/ˈɡrædʒuəl/|adj.:渐进的；逐步的
granularity|/ˌɡrænjuˈlærəti/|n.:粒度
grant|/ɡrɑːnt/|v.:授予；准许;n.:资助项目
graph|/ɡrɑːf/|n.:图（图结构）；图表
grasp|/ɡrɑːsp/|v.:理解；抓取;n.:把握
gray|/ɡreɪ/|adj.:灰度的；灰色的
greedy|/ˈɡriːdi/|adj.:贪心的（贪心算法）
grid|/ɡrɪd/|n.:网格；栅格
ground|/ɡraʊnd/|n.:基准（ground truth）；接地;v.:建立在…基础上
group|/ɡruːp/|n.:组；群（群论）;v.:分组
grow|/ɡrəʊ/|v.:增长；扩大
growth|/ɡrəʊθ/|n.:增长
guarantee|/ˌɡærənˈtiː/|v.:保证；确保;n.:理论保证
guard|/ɡɑːd/|v.:防范；保护;n.:守卫条件
guidance|/ˈɡaɪdns/|n.:引导（如分类器引导）
guide|/ɡaɪd/|v.:引导；指导;n.:指南
hallucination|/həˌluːsɪˈneɪʃn/|n.:幻觉（模型虚构内容）
halt|/hɔːlt/|v.:停止；终止
handcrafted|/ˌhændˈkrɑːftɪd/|adj.:手工设计的
handle|/ˈhændl/|v.:处理；应对;n.:句柄
hardware|/ˈhɑːdweə(r)/|n.:硬件
harmonic|/hɑːˈmɒnɪk/|adj.:调和的；谐波的;n.:谐波
harness|/ˈhɑːnɪs/|v.:利用；驾驭
hash|/hæʃ/|n.:哈希；散列;v.:散列映射
head|/hed/|n.:注意力头；预测头；头部
heavy|/ˈhevi/|adj.:繁重的；重尾的（heavy-tailed）
help|/help/|v.:帮助；有助于;n.:帮助
hence|/hens/|adv.:因此；由此
heterogeneous|/ˌhetərəˈdʒiːniəs/|adj.:异构的；异质的
heuristic|/hjuˈrɪstɪk/|adj.:启发式的;n.:启发式规则
hidden|/ˈhɪdn/|adj.:隐藏的（如隐层、隐状态）
hierarchical|/ˌhaɪəˈrɑːkɪkl/|adj.:层次化的；分层的
hierarchy|/ˈhaɪərɑːki/|n.:层级结构；层次体系
high-dimensional|/ˌhaɪ daɪˈmenʃənl/|adj.:高维的
highlight|/ˈhaɪlaɪt/|v.:突出显示；强调;n.:亮点
hinder|/ˈhɪndə(r)/|v.:阻碍；妨碍
hint|/hɪnt/|n.:提示；线索;v.:暗示
histogram|/ˈhɪstəɡræm/|n.:直方图
history|/ˈhɪstri/|n.:历史记录
hold|/həʊld/|v.:成立（定理成立）；保持；容纳
holistic|/həˈlɪstɪk/|adj.:整体的；全局性的
homogeneous|/ˌhɒməˈdʒiːniəs/|adj.:同质的；齐次的；均匀的
horizon|/həˈraɪzn/|n.:时间跨度；预测步长；视界
host|/həʊst/|n.:主机；宿主;v.:托管；承载
hybrid|/ˈhaɪbrɪd/|adj.:混合的;n.:混合方法
hyperparameter|/ˌhaɪpəpəˈræmɪtə(r)/|n.:超参数
hypothesis|/haɪˈpɒθəsɪs/|n.:假设；假说
hypothesize|/haɪˈpɒθəsaɪz/|v.:假设；推测
ideal|/aɪˈdiːəl/|adj.:理想的
identical|/aɪˈdentɪkl/|adj.:完全相同的；恒等的
identification|/aɪˌdentɪfɪˈkeɪʃn/|n.:识别；辨识
identify|/aɪˈdentɪfaɪ/|v.:识别；确定；找出
identity|/aɪˈdentəti/|n.:恒等映射；单位矩阵；身份
ignore|/ɪɡˈnɔː(r)/|v.:忽略
ill-posed|/ˌɪl ˈpəʊzd/|adj.:不适定的；病态的
illuminate|/ɪˈluːmɪneɪt/|v.:照明；阐明
illumination|/ɪˌluːmɪˈneɪʃn/|n.:光照；照明
illustrate|/ˈɪləstreɪt/|v.:图解说明；阐明；展示
image|/ˈɪmɪdʒ/|n.:图像；像
imaging|/ˈɪmɪdʒɪŋ/|n.:成像
immediate|/ɪˈmiːdiət/|adj.:直接的；立即的
impact|/ˈɪmpækt/|n.:影响；冲击;v.:影响
impair|/ɪmˈpeə(r)/|v.:损害；削弱
impede|/ɪmˈpiːd/|v.:阻碍；妨碍
imperative|/ɪmˈperətɪv/|adj.:至关重要的；命令式的
implement|/ˈɪmplɪment/|v.:实现；实施
implementation|/ˌɪmplɪmenˈteɪʃn/|n.:实现；代码实现
implication|/ˌɪmplɪˈkeɪʃn/|n.:含义；启示；推论
implicit|/ɪmˈplɪsɪt/|adj.:隐式的；内隐的
imply|/ɪmˈplaɪ/|v.:意味着；蕴含；表明
importance|/ɪmˈpɔːtns/|n.:重要性；权重
important|/ɪmˈpɔːtnt/|adj.:重要的
impose|/ɪmˈpəʊz/|v.:施加（约束）；强制
impractical|/ɪmˈpræktɪkl/|adj.:不切实际的；难以实行的
improve|/ɪmˈpruːv/|v.:改进；提升
improvement|/ɪmˈpruːvmənt/|n.:改进；提升幅度
inaccurate|/ɪnˈækjərət/|adj.:不准确的
inadequate|/ɪnˈædɪkwət/|adj.:不充分的；不足的
incentive|/ɪnˈsentɪv/|n.:激励；动机
incidence|/ˈɪnsɪdəns/|n.:入射（如入射角）；发生率
include|/ɪnˈkluːd/|v.:包含；包括
incomplete|/ˌɪnkəmˈpliːt/|adj.:不完整的；不完备的
incorporate|/ɪnˈkɔːpəreɪt/|v.:融入；结合；纳入
increase|/ɪnˈkriːs/|v.:增加；提高;n.:增长
incremental|/ˌɪŋkrəˈmentl/|adj.:增量的；逐步的
incur|/ɪnˈkɜː(r)/|v.:带来（开销）；招致
indeed|/ɪnˈdiːd/|adv.:确实；实际上
independent|/ˌɪndɪˈpendənt/|adj.:独立的；无关的
index|/ˈɪndeks/|n.:索引；指标；下标;v.:建立索引
indicate|/ˈɪndɪkeɪt/|v.:表明；指示
indicator|/ˈɪndɪkeɪtə(r)/|n.:指标；示性函数
indirect|/ˌɪndəˈrekt/|adj.:间接的
individual|/ˌɪndɪˈvɪdʒuəl/|adj.:单个的；个体的;n.:个体
induce|/ɪnˈdjuːs/|v.:诱导；导出；引起
inductive|/ɪnˈdʌktɪv/|adj.:归纳的（如归纳偏置）
inequality|/ˌɪnɪˈkwɒləti/|n.:不等式；不均衡
inevitable|/ɪnˈevɪtəbl/|adj.:不可避免的
infeasible|/ɪnˈfiːzəbl/|adj.:不可行的
infer|/ɪnˈfɜː(r)/|v.:推断；推理
inference|/ˈɪnfərəns/|n.:推理；推断
inferior|/ɪnˈfɪəriə(r)/|adj.:较差的；次优的
infinite|/ˈɪnfɪnət/|adj.:无穷的；无限的
infinity|/ɪnˈfɪnəti/|n.:无穷大
influence|/ˈɪnfluəns/|n.:影响;v.:影响
inform|/ɪnˈfɔːm/|v.:提供信息；指导
information|/ˌɪnfəˈmeɪʃn/|n.:信息
informative|/ɪnˈfɔːmətɪv/|adj.:信息量大的；有启发性的
inherent|/ɪnˈherənt/|adj.:固有的；内在的
inherently|/ɪnˈherəntli/|adv.:固有地；本质上
inherit|/ɪnˈherɪt/|v.:继承
inhibit|/ɪnˈhɪbɪt/|v.:抑制
initial|/ɪˈnɪʃl/|adj.:初始的
initialization|/ɪˌnɪʃəlaɪˈzeɪʃn/|n.:初始化
initialize|/ɪˈnɪʃəlaɪz/|v.:初始化
initiate|/ɪˈnɪʃieɪt/|v.:启动；发起
inject|/ɪnˈdʒekt/|v.:注入
injection|/ɪnˈdʒekʃn/|n.:注入；单射
inner|/ˈɪnə(r)/|adj.:内部的；内积的（inner product）
innovation|/ˌɪnəˈveɪʃn/|n.:创新
innovative|/ˈɪnəveɪtɪv/|adj.:创新的
input|/ˈɪnpʊt/|n.:输入;v.:输入
inquiry|/ɪnˈkwaɪəri/|n.:探究；查询
insensitive|/ɪnˈsensətɪv/|adj.:不敏感的；鲁棒的
insert|/ɪnˈsɜːt/|v.:插入
insight|/ˈɪnsaɪt/|n.:洞见；深刻见解
inspect|/ɪnˈspekt/|v.:检查；审视
inspection|/ɪnˈspekʃn/|n.:检查；观察
inspire|/ɪnˈspaɪə(r)/|v.:启发
instability|/ˌɪnstəˈbɪləti/|n.:不稳定性
instance|/ˈɪnstəns/|n.:实例；样本；情况
instant|/ˈɪnstənt/|adj.:即时的；瞬时的;n.:瞬间
instantiate|/ɪnˈstænʃieɪt/|v.:实例化
instead|/ɪnˈsted/|adv.:代替；反而
instruction|/ɪnˈstrʌkʃn/|n.:指令；说明
instrument|/ˈɪnstrəmənt/|n.:仪器；工具
insufficient|/ˌɪnsəˈfɪʃnt/|adj.:不足的；不充分的
intact|/ɪnˈtækt/|adj.:完好无损的；原封不动的
integer|/ˈɪntɪdʒə(r)/|n.:整数
integral|/ˈɪntɪɡrəl/|n.:积分;adj.:不可或缺的；整的
integrate|/ˈɪntɪɡreɪt/|v.:积分；集成；整合
integration|/ˌɪntɪˈɡreɪʃn/|n.:积分；集成；融合
integrity|/ɪnˈteɡrəti/|n.:完整性；一致性
intelligent|/ɪnˈtelɪdʒənt/|adj.:智能的
intend|/ɪnˈtend/|v.:旨在；打算
intense|/ɪnˈtens/|adj.:强烈的；高强度的
intensity|/ɪnˈtensəti/|n.:强度；光强；像素灰度值
intensive|/ɪnˈtensɪv/|adj.:密集型的（如计算密集型）
intent|/ɪnˈtent/|n.:意图；目的
interact|/ˌɪntərˈækt/|v.:交互；相互作用
interaction|/ˌɪntərˈækʃn/|n.:交互；相互作用项
interactive|/ˌɪntərˈæktɪv/|adj.:交互式的
intercept|/ˌɪntəˈsept/|v.:拦截;n.:截距
interchange|/ˌɪntəˈtʃeɪndʒ/|v.:互换；交换顺序
interest|/ˈɪntrəst/|n.:关注（region of interest）；兴趣
interface|/ˈɪntəfeɪs/|n.:接口；界面
interference|/ˌɪntəˈfɪərəns/|n.:干涉；干扰
interior|/ɪnˈtɪəriə(r)/|n.:内部;adj.:内部的；内点的
intermediate|/ˌɪntəˈmiːdiət/|adj.:中间的（如中间层）
internal|/ɪnˈtɜːnl/|adj.:内部的
interpolate|/ɪnˈtɜːpəleɪt/|v.:插值
interpolation|/ɪnˌtɜːpəˈleɪʃn/|n.:插值
interpret|/ɪnˈtɜːprɪt/|v.:解释；理解
interpretability|/ɪnˌtɜːprɪtəˈbɪləti/|n.:可解释性
interpretable|/ɪnˈtɜːprɪtəbl/|adj.:可解释的
interpretation|/ɪnˌtɜːprəˈteɪʃn/|n.:解释；诠释
intersect|/ˌɪntəˈsekt/|v.:相交
intersection|/ˌɪntəˈsekʃn/|n.:交集；交点
interval|/ˈɪntəvl/|n.:区间（如置信区间）；间隔
intervention|/ˌɪntəˈvenʃn/|n.:干预（因果干预）
intractable|/ɪnˈtræktəbl/|adj.:难解的；难以精确计算的
intricate|/ˈɪntrɪkət/|adj.:错综复杂的；精细的
intrinsic|/ɪnˈtrɪnzɪk/|adj.:内在的；本征的；固有的
introduce|/ˌɪntrəˈdjuːs/|v.:引入；介绍；提出
introduction|/ˌɪntrəˈdʌkʃn/|n.:引言；介绍；引入
intuition|/ˌɪntjuˈɪʃn/|n.:直觉；直观理解
intuitive|/ɪnˈtjuːɪtɪv/|adj.:直观的；符合直觉的
invalid|/ɪnˈvælɪd/|adj.:无效的
invariance|/ɪnˈveəriəns/|n.:不变性
invariant|/ɪnˈveəriənt/|adj.:不变的;n.:不变量
inverse|/ˌɪnˈvɜːs/|adj.:逆的；反演的;n.:逆矩阵；逆问题
inversion|/ɪnˈvɜːʃn/|n.:反演；求逆
invert|/ɪnˈvɜːt/|v.:求逆；反转
invertible|/ɪnˈvɜːtəbl/|adj.:可逆的
investigate|/ɪnˈvestɪɡeɪt/|v.:研究；考察；探究
investigation|/ɪnˌvestɪˈɡeɪʃn/|n.:研究；调查
involve|/ɪnˈvɒlv/|v.:涉及；包含
irreducible|/ˌɪrɪˈdjuːsəbl/|adj.:不可约的；不可简化的
irrelevant|/ɪˈreləvənt/|adj.:无关的；不相关的
isolated|/ˈaɪsəleɪtɪd/|adj.:孤立的；隔离的
issue|/ˈɪʃuː/|n.:问题；议题;v.:发出
item|/ˈaɪtəm/|n.:项目；条目；样本项
iterate|/ˈɪtəreɪt/|v.:迭代
iteration|/ˌɪtəˈreɪʃn/|n.:迭代；迭代步
iterative|/ˈɪtərətɪv/|adj.:迭代的
Jacobian|/dʒəˈkəʊbiən/|n.:雅可比矩阵
joint|/dʒɔɪnt/|adj.:联合的（如联合分布）;n.:关节
judge|/dʒʌdʒ/|v.:判断；评判;n.:评判器
jump|/dʒʌmp/|v.:跳跃;n.:跳变
justify|/ˈdʒʌstɪfaɪ/|v.:证明…合理；论证
keep|/kiːp/|v.:保持；保留
kernel|/ˈkɜːnl/|n.:核；核函数；卷积核；内核
key|/kiː/|n.:键（Key）；密钥；关键;adj.:关键的
knowledge|/ˈnɒlɪdʒ/|n.:知识
known|/nəʊn/|adj.:已知的
label|/ˈleɪbl/|n.:标签；标注;v.:打标签；标注
lack|/læk/|v.:缺乏;n.:缺乏；不足
lag|/læɡ/|n.:滞后；时延;v.:滞后
Lagrangian|/ləˈɡrɑːndʒiən/|n.:拉格朗日函数
landscape|/ˈlændskeɪp/|n.:损失曲面（loss landscape）；全景格局
language|/ˈlæŋɡwɪdʒ/|n.:语言
large|/lɑːdʒ/|adj.:大的；大规模的
latent|/ˈleɪtnt/|adj.:潜在的；隐空间的（latent space）
latency|/ˈleɪtnsi/|n.:延迟；响应耗时
later|/ˈleɪtə(r)/|adv.:随后;adj.:后期的
latter|/ˈlætə(r)/|n.:后者;adj.:后者的
launch|/lɔːntʃ/|v.:启动；发布
law|/lɔː/|n.:定律；法则（如缩放定律 scaling law）
layer|/ˈleɪə(r)/|n.:层（网络层）
layout|/ˈleɪaʊt/|n.:版面布局；排布
lead|/liːd/|v.:导致（lead to）；领先
leakage|/ˈliːkɪdʒ/|n.:泄漏（如数据泄漏）
learn|/lɜːn/|v.:学习
learnable|/ˈlɜːnəbl/|adj.:可学习的
learner|/ˈlɜːnə(r)/|n.:学习者；学习器
learning|/ˈlɜːnɪŋ/|n.:学习（机器学习）
least|/liːst/|adj.:最小的（如最小二乘 least squares）
leave|/liːv/|v.:留作；保持
lemma|/ˈlemə/|n.:引理；词元
length|/leŋθ/|n.:长度
lens|/lenz/|n.:透镜；镜头；视角
level|/ˈlevl/|n.:水平；层级；级别
leverage|/ˈlevərɪdʒ/|v.:利用；借助;n.:杠杆作用
lexical|/ˈleksɪkl/|adj.:词汇的；词法的
lexicon|/ˈleksɪkən/|n.:词典；词表
library|/ˈlaɪbrəri/|n.:库；函数库；文献库
light|/laɪt/|n.:光;adj.:轻量的；浅色的
lightweight|/ˈlaɪtweɪt/|adj.:轻量级的
likelihood|/ˈlaɪklihʊd/|n.:似然（似然函数）；可能性
likely|/ˈlaɪkli/|adj.:很可能的;adv.:很可能
limit|/ˈlɪmɪt/|n.:极限；上限；限制;v.:限制
limitation|/ˌlɪmɪˈteɪʃn/|n.:局限性；限制
limited|/ˈlɪmɪtɪd/|adj.:有限的；受限的
line|/laɪn/|n.:直线；行；路线
linear|/ˈlɪniə(r)/|adj.:线性的
linearity|/ˌlɪniˈærəti/|n.:线性度；线性性质
link|/lɪŋk/|n.:链接；关联;v.:连接；关联
list|/lɪst/|n.:列表;v.:列出
literal|/ˈlɪtərəl/|adj.:字面的；直译的
literature|/ˈlɪtrətʃə(r)/|n.:文献
load|/ləʊd/|v.:加载；读取;n.:负载
loader|/ˈləʊdə(r)/|n.:加载器；装载程序
local|/ˈləʊkl/|adj.:局部的；本地的
locality|/ləʊˈkæləti/|n.:局部性
localize|/ˈləʊkəlaɪz/|v.:定位；本地化
locate|/ləʊˈkeɪt/|v.:定位；位于
location|/ləʊˈkeɪʃn/|n.:位置
log|/lɒɡ/|n.:对数；日志;v.:记录
logic|/ˈlɒdʒɪk/|n.:逻辑
logical|/ˈlɒdʒɪkl/|adj.:逻辑的
long-range|/ˌlɒŋ ˈreɪndʒ/|adj.:长程的；远距离的
lookup|/ˈlʊkʌp/|n.:查表；查词；检索
loop|/luːp/|n.:循环；回路
loss|/lɒs/|n.:损失；损失函数；损耗
lossless|/ˈlɒsləs/|adj.:无损的
low-rank|/ˌləʊ ˈræŋk/|adj.:低秩的（如 LoRA）
lower|/ˈləʊə(r)/|adj.:下界的（lower bound）；较低的;v.:降低
machine|/məˈʃiːn/|n.:机器
macro|/ˈmækrəʊ/|n.:宏（LaTeX 宏）；宏观
magnitude|/ˈmæɡnɪtjuːd/|n.:幅值；数量级（order of magnitude）；大小
main|/meɪn/|adj.:主要的；核心的
mainstream|/ˈmeɪnstriːm/|adj.:主流的;n.:主流
maintain|/meɪnˈteɪn/|v.:保持；维护
major|/ˈmeɪdʒə(r)/|adj.:主要的；重大的
majority|/məˈdʒɒrəti/|n.:大多数；多数投票
make|/meɪk/|v.:使；制作；构成
manifold|/ˈmænɪfəʊld/|n.:流形;adj.:多方面的
manipulate|/məˈnɪpjuleɪt/|v.:操控；处理；变换
manner|/ˈmænə(r)/|n.:方式
manual|/ˈmænjuəl/|adj.:手动的；人工的;n.:手册
map|/mæp/|n.:映射；特征图（feature map）;v.:映射
mapping|/ˈmæpɪŋ/|n.:映射；对应关系
margin|/ˈmɑːdʒɪn/|n.:间隔（分类间隔）；页边距；余量
marginal|/ˈmɑːdʒɪnl/|adj.:边缘的（边缘分布）；轻微的
mark|/mɑːk/|v.:标记；标志着;n.:标记
Markov|/ˈmɑːkɒv/|adj.:马尔可夫的
mask|/mɑːsk/|n.:掩码；遮罩;v.:掩蔽
mass|/mæs/|n.:质量；大量
match|/mætʃ/|v.:匹配；吻合;n.:匹配
material|/məˈtɪəriəl/|n.:材料；资料;adj.:实质性的
mathematical|/ˌmæθəˈmætɪkl/|adj.:数学的
matrix|/ˈmeɪtrɪks/|n.:矩阵
matter|/ˈmætə(r)/|n.:物质；问题;v.:重要
maximal|/ˈmæksɪml/|adj.:极大的
maximize|/ˈmæksɪmaɪz/|v.:最大化
maximum|/ˈmæksɪməm/|n.:最大值;adj.:最大的
mean|/miːn/|n.:均值；平均;v.:意味着;adj.:平均的
meaning|/ˈmiːnɪŋ/|n.:含义；意义
meaningful|/ˈmiːnɪŋfl/|adj.:有意义的；有效的
means|/miːnz/|n.:手段；方法（by means of）
measure|/ˈmeʒə(r)/|v.:测量；度量;n.:测度；指标；措施
measurement|/ˈmeʒəmənt/|n.:测量值；观测值；测量
mechanism|/ˈmekənɪzəm/|n.:机制；机理
median|/ˈmiːdiən/|n.:中位数
medium|/ˈmiːdiəm/|n.:介质；媒介;adj.:中等的
meet|/miːt/|v.:满足（条件）；达到
member|/ˈmembə(r)/|n.:成员；项
memory|/ˈmeməri/|n.:显存；内存；记忆
mention|/ˈmenʃn/|v.:提及;n.:提及
merge|/mɜːdʒ/|v.:合并；融合
merit|/ˈmerɪt/|n.:优点；价值
mesh|/meʃ/|n.:网格；三维网格
message|/ˈmesɪdʒ/|n.:消息（如消息传递）
meta|/ˈmetə/|adj.:元的（如元学习 meta-learning）
metadata|/ˈmetədeɪtə/|n.:元数据
method|/ˈmeθəd/|n.:方法
methodology|/ˌmeθəˈdɒlədʒi/|n.:方法论；研究方法
metric|/ˈmetrɪk/|n.:评价指标；度量
micro|/ˈmaɪkrəʊ/|adj.:微观的；微小的
mild|/maɪld/|adj.:温和的；宽松的（如温和假设）
mimic|/ˈmɪmɪk/|v.:模仿；模拟
minimal|/ˈmɪnɪml/|adj.:极小的；最小的
minimize|/ˈmɪnɪmaɪz/|v.:最小化
minimum|/ˈmɪnɪməm/|n.:最小值;adj.:最小的
minor|/ˈmaɪnə(r)/|adj.:次要的；轻微的;n.:子式
mismatch|/ˈmɪsmætʃ/|n.:失配；不匹配
missing|/ˈmɪsɪŋ/|adj.:缺失的
mitigate|/ˈmɪtɪɡeɪt/|v.:缓解；减轻
mix|/mɪks/|v.:混合
mixture|/ˈmɪkstʃə(r)/|n.:混合（如混合高斯、混合专家）
modal|/ˈməʊdl/|adj.:模态的
modality|/məʊˈdæləti/|n.:模态（如文本、图像模态）
mode|/məʊd/|n.:模式；众数；模态
model|/ˈmɒdl/|n.:模型;v.:对…建模
modeling|/ˈmɒdlɪŋ/|n.:建模
moderate|/ˈmɒdərət/|adj.:适度的；中等的
modern|/ˈmɒdn/|adj.:现代的
modification|/ˌmɒdɪfɪˈkeɪʃn/|n.:修改；改进
modify|/ˈmɒdɪfaɪ/|v.:修改；调整
modular|/ˈmɒdjələ(r)/|adj.:模块化的
modulate|/ˈmɒdjuleɪt/|v.:调制；调节
modulation|/ˌmɒdjuˈleɪʃn/|n.:调制
module|/ˈmɒdjuːl/|n.:模块
moment|/ˈməʊmənt/|n.:矩（如一阶矩、二阶矩）；时刻
momentum|/məˈmentəm/|n.:动量
monitor|/ˈmɒnɪtə(r)/|v.:监控；监测
monotonic|/ˌmɒnəˈtɒnɪk/|adj.:单调的
Monte-Carlo|/ˌmɒnti ˈkɑːləʊ/|adj.:蒙特卡洛的（随机采样）
moreover|/mɔːrˈəʊvə(r)/|adv.:此外；而且
morphology|/mɔːˈfɒlədʒi/|n.:形态学；词法形态
motion|/ˈməʊʃn/|n.:运动
motivate|/ˈməʊtɪveɪt/|v.:启发；作为…的动机
motivation|/ˌməʊtɪˈveɪʃn/|n.:研究动机；出发点
mount|/maʊnt/|v.:挂载；增加
multi-scale|/ˌmʌlti ˈskeɪl/|adj.:多尺度的
multimodal|/ˌmʌltiˈməʊdl/|adj.:多模态的
multiple|/ˈmʌltɪpl/|adj.:多个的；多重的;n.:倍数
multiply|/ˈmʌltɪplaɪ/|v.:相乘；倍增
mutual|/ˈmjuːtʃuəl/|adj.:相互的；互（如互信息 mutual information）
naive|/naɪˈiːv/|adj.:朴素的（如朴素基线）
narrow|/ˈnærəʊ/|adj.:窄的;v.:缩小
native|/ˈneɪtɪv/|adj.:原生的
natural|/ˈnætʃrəl/|adj.:自然的
nature|/ˈneɪtʃə(r)/|n.:本质；性质；自然
navigate|/ˈnævɪɡeɪt/|v.:导航；浏览
near|/nɪə(r)/|adj.:接近的;prep.:靠近
nearly|/ˈnɪəli/|adv.:几乎；近似
necessary|/ˈnesəsəri/|adj.:必要的（必要条件）
necessitate|/nəˈsesɪteɪt/|v.:使成为必要；需要
negate|/nɪˈɡeɪt/|v.:取反；否定
negative|/ˈneɡətɪv/|adj.:负的；负样本的；阴性的
neglect|/nɪˈɡlekt/|v.:忽略
negligible|/ˈneɡlɪdʒəbl/|adj.:可忽略不计的
neighbor|/ˈneɪbə(r)/|n.:近邻（如最近邻）
neighborhood|/ˈneɪbəhʊd/|n.:邻域
nested|/ˈnestɪd/|adj.:嵌套的
network|/ˈnetwɜːk/|n.:网络；神经网络
neural|/ˈnjʊərəl/|adj.:神经的；神经网络的
neutral|/ˈnjuːtrəl/|adj.:中性的；中立的
nevertheless|/ˌnevəðəˈles/|adv.:然而；尽管如此
node|/nəʊd/|n.:节点
noise|/nɔɪz/|n.:噪声
noisy|/ˈnɔɪzi/|adj.:含噪的；嘈杂的
nominal|/ˈnɒmɪnl/|adj.:标称的；名义上的
non-convex|/ˌnɒn ˈkɒnveks/|adj.:非凸的
non-linear|/ˌnɒn ˈlɪniə(r)/|adj.:非线性的
nonlinear|/ˌnɒnˈlɪniə(r)/|adj.:非线性的
non-trivial|/ˌnɒn ˈtrɪviəl/|adj.:非平凡的；有相当难度的
nontrivial|/ˌnɒnˈtrɪviəl/|adj.:非平凡的；不可忽视的
norm|/nɔːm/|n.:范数；准则
normal|/ˈnɔːml/|adj.:正态的；法向的；正常的
normalization|/ˌnɔːməlaɪˈzeɪʃn/|n.:归一化；标准化
normalize|/ˈnɔːməlaɪz/|v.:归一化；标准化
notable|/ˈnəʊtəbl/|adj.:值得注意的；显著的
notably|/ˈnəʊtəbli/|adv.:尤其；显著地
notation|/nəʊˈteɪʃn/|n.:记号；符号表示
note|/nəʊt/|v.:注意到；指出;n.:笔记；注释
notice|/ˈnəʊtɪs/|v.:注意到;n.:提示
notion|/ˈnəʊʃn/|n.:概念；观念
novel|/ˈnɒvl/|adj.:新颖的；创新的
novelty|/ˈnɒvlti/|n.:新颖性；创新点
nuance|/ˈnjuːɑːns/|n.:细微差别
null|/nʌl/|adj.:零的（如零空间、零假设）；空的
number|/ˈnʌmbə(r)/|n.:数量；数字；编号
numeric|/njuːˈmerɪk/|adj.:数值的
numerical|/njuːˈmerɪkl/|adj.:数值的（数值计算）
numerous|/ˈnjuːmərəs/|adj.:大量的；众多的
object|/ˈɒbdʒɪkt/|n.:目标；物体；对象
objective|/əbˈdʒektɪv/|n.:目标函数；目标;adj.:客观的
observability|/əbˌzɜːvəˈbɪləti/|n.:可观测性
observable|/əbˈzɜːvəbl/|adj.:可观测的;n.:可观测量
observation|/ˌɒbzəˈveɪʃn/|n.:观测值；观察结果
observe|/əbˈzɜːv/|v.:观察到；观测
obstacle|/ˈɒbstəkl/|n.:障碍；难题
obtain|/əbˈteɪn/|v.:获得；得出
obvious|/ˈɒbviəs/|adj.:明显的
occlusion|/əˈkluːʒn/|n.:遮挡
occupy|/ˈɒkjupaɪ/|v.:占用；占据
occur|/əˈkɜː(r)/|v.:发生；出现
occurrence|/əˈkʌrəns/|n.:出现；发生次数
off-the-shelf|/ˌɒf ðə ˈʃelf/|adj.:现成的；开箱即用的
offer|/ˈɒfə(r)/|v.:提供；带来
offset|/ˈɒfset/|n.:偏移量;v.:抵消
omit|/əˈmɪt/|v.:省略；遗漏
on-demand|/ˌɒn dɪˈmɑːnd/|adj.:按需的
online|/ˌɒnˈlaɪn/|adj.:在线的
opaque|/əʊˈpeɪk/|adj.:不透明的；黑盒的
open|/ˈəʊpən/|adj.:开放的；公开的;v.:打开
operate|/ˈɒpəreɪt/|v.:运行；操作；作用
operation|/ˌɒpəˈreɪʃn/|n.:运算；操作
operator|/ˈɒpəreɪtə(r)/|n.:算子；运算符
optical|/ˈɒptɪkl/|adj.:光学的
optics|/ˈɒptɪks/|n.:光学
optimal|/ˈɒptɪməl/|adj.:最优的
optimality|/ˌɒptɪˈmæləti/|n.:最优性
optimization|/ˌɒptɪmaɪˈzeɪʃn/|n.:优化；最优化
optimize|/ˈɒptɪmaɪz/|v.:优化
optimizer|/ˈɒptɪmaɪzə(r)/|n.:优化器
optimum|/ˈɒptɪməm/|n.:最优值；极值点
option|/ˈɒpʃn/|n.:选项；选择
optional|/ˈɒpʃənl/|adj.:可选的
oracle|/ˈɒrəkl/|n.:理想上界模型（Oracle）；先知基准
order|/ˈɔːdə(r)/|n.:阶（一阶/二阶）；顺序；数量级;v.:排序
ordinary|/ˈɔːdnri/|adj.:普通的；常（如常微分方程）
organize|/ˈɔːɡənaɪz/|v.:组织；编排
orient|/ˈɔːrient/|v.:定向；面向
orientation|/ˌɔːriənˈteɪʃn/|n.:朝向；方向
origin|/ˈɒrɪdʒɪn/|n.:原点；来源；源域名
original|/əˈrɪdʒənl/|adj.:原始的；独创的
originate|/əˈrɪdʒɪneɪt/|v.:起源于；产生于
orthogonal|/ɔːˈθɒɡənl/|adj.:正交的
oscillation|/ˌɒsɪˈleɪʃn/|n.:振荡
otherwise|/ˈʌðəwaɪz/|adv.:否则；在其他情况下
outcome|/ˈaʊtkʌm/|n.:结果；产出
outer|/ˈaʊtə(r)/|adj.:外部的；外积的（outer product）
outlier|/ˈaʊtlaɪə(r)/|n.:离群点；异常值
outline|/ˈaʊtlaɪn/|v.:概述；勾勒;n.:大纲；轮廓
outperform|/ˌaʊtpəˈfɔːm/|v.:优于；性能超越
output|/ˈaʊtpʊt/|n.:输出;v.:输出
overall|/ˌəʊvərˈɔːl/|adj.:整体的；总体的;adv.:总体上
overcome|/ˌəʊvəˈkʌm/|v.:克服；解决
overfit|/ˌəʊvəˈfɪt/|v.:过拟合
overfitting|/ˌəʊvəˈfɪtɪŋ/|n.:过拟合
overhead|/ˈəʊvəhed/|n.:额外开销
overlap|/ˌəʊvəˈlæp/|v.:重叠；交叠;n.:重叠区域
overlay|/ˈəʊvəleɪ/|n.:浮层；叠加层;v.:叠加
overlook|/ˌəʊvəˈlʊk/|v.:忽视；忽略
override|/ˌəʊvəˈraɪd/|v.:覆盖；重写
overview|/ˈəʊvəvjuː/|n.:概览；综述
owe|/əʊ/|v.:归功于（owing to 由于）
pace|/peɪs/|n.:速度；步伐
pack|/pæk/|v.:打包；填充
package|/ˈpækɪdʒ/|n.:软件包；封装;v.:打包
pad|/pæd/|v.:填充（零填充）
padding|/ˈpædɪŋ/|n.:填充（Padding）
pair|/peə(r)/|n.:对；配对;v.:配对
pairwise|/ˈpeəwaɪz/|adj.:成对的；两两的
panel|/ˈpænl/|n.:面板；子图面板
paper|/ˈpeɪpə(r)/|n.:论文；纸张
paradigm|/ˈpærədaɪm/|n.:范式
paragraph|/ˈpærəɡrɑːf/|n.:段落
parallel|/ˈpærəlel/|adj.:并行的；平行的
parameter|/pəˈræmɪtə(r)/|n.:参数
parameterize|/pəˈræmɪtəraɪz/|v.:参数化
parametric|/ˌpærəˈmetrɪk/|adj.:参数化的
parse|/pɑːz/|v.:解析（语法解析）
parser|/ˈpɑːzə(r)/|n.:解析器
part|/pɑːt/|n.:部分；部件
partial|/ˈpɑːʃl/|adj.:部分的；偏（如偏导数）
particle|/ˈpɑːtɪkl/|n.:粒子；质点
particular|/pəˈtɪkjələ(r)/|adj.:特定的；尤其（in particular）
partition|/pɑːˈtɪʃn/|n.:划分；分区；配分函数;v.:划分
pass|/pɑːs/|v.:传递；通过;n.:遍（如前向传播 forward pass）
passage|/ˈpæsɪdʒ/|n.:段落；文段；通道
passive|/ˈpæsɪv/|adj.:被动的；无源的
patch|/pætʃ/|n.:图像块（Patch）；补丁
path|/pɑːθ/|n.:路径；通路
pathway|/ˈpɑːθweɪ/|n.:通路；途径
pattern|/ˈpætn/|n.:模式；规律；图案
pause|/pɔːz/|v.:暂停;n.:暂停
payload|/ˈpeɪləʊd/|n.:有效载荷；请求体数据
peak|/piːk/|n.:峰值；波峰
penalize|/ˈpiːnəlaɪz/|v.:惩罚（施加正则惩罚项）
penalty|/ˈpenəlti/|n.:惩罚项
pending|/ˈpendɪŋ/|adj.:待处理的；等待中的
perceive|/pəˈsiːv/|v.:感知
perception|/pəˈsepʃn/|n.:感知
perceptual|/pəˈseptʃuəl/|adj.:感知的
perform|/pəˈfɔːm/|v.:执行；表现
performance|/pəˈfɔːməns/|n.:性能；表现
period|/ˈpɪəriəd/|n.:周期；时期
periodic|/ˌpɪəriˈɒdɪk/|adj.:周期性的
peripheral|/pəˈrɪfərəl/|adj.:外围的；周边的
permeability|/ˌpɜːmiəˈbɪləti/|n.:磁导率；渗透率
permission|/pəˈmɪʃn/|n.:权限；许可
permit|/pəˈmɪt/|v.:允许
permutation|/ˌpɜːmjuˈteɪʃn/|n.:排列；置换
perplexity|/pəˈpleksəti/|n.:困惑度（语言模型指标）
persist|/pəˈsɪst/|v.:持久化保存；持续存在
persistent|/pəˈsɪstənt/|adj.:持久的；持续的
perspective|/pəˈspektɪv/|n.:视角；透视
perturb|/pəˈtɜːb/|v.:扰动；微扰
perturbation|/ˌpɜːtəˈbeɪʃn/|n.:扰动；摄动
pervasive|/pəˈveɪsɪv/|adj.:普遍存在的
phase|/feɪz/|n.:相位；阶段；相
phenomenon|/fəˈnɒmɪnən/|n.:现象
photon|/ˈfəʊtɒn/|n.:光子
phrase|/freɪz/|n.:短语;v.:措辞
physical|/ˈfɪzɪkl/|adj.:物理的
physics|/ˈfɪzɪks/|n.:物理学；物理规律
piecewise|/ˈpiːswaɪz/|adj.:分段的（如分段线性）
pilot|/ˈpaɪlət/|adj.:初步的；预实验的
pinpoint|/ˈpɪnpɔɪnt/|v.:精准定位；查明
pioneer|/ˌpaɪəˈnɪə(r)/|v.:开创;n.:先驱
pipeline|/ˈpaɪplaɪn/|n.:流水线；处理流程
pixel|/ˈpɪksl/|n.:像素
place|/pleɪs/|v.:放置;n.:位置
placeholder|/ˈpleɪshəʊldə(r)/|n.:占位符
plain|/pleɪn/|adj.:纯文本的；简明的；朴素的
planar|/ˈpleɪnə(r)/|adj.:平面的
plane|/pleɪn/|n.:平面
platonic|/pləˈtɒnɪk/|adj.:理想原型的
plausible|/ˈplɔːzəbl/|adj.:合理的；看似可信的
plot|/plɒt/|n.:绘图；曲线图;v.:绘制
plug-and-play|/ˌplʌɡ ənd ˈpleɪ/|adj.:即插即用的
point|/pɔɪnt/|n.:点；要点;v.:指出
pointwise|/ˈpɔɪntwaɪz/|adj.:逐点的
polar|/ˈpəʊlə(r)/|adj.:极坐标的；极化的
polarization|/ˌpəʊləraɪˈzeɪʃn/|n.:偏振；极化
policy|/ˈpɒləsi/|n.:策略（强化学习策略）
polynomial|/ˌpɒlɪˈnəʊmiəl/|n.:多项式;adj.:多项式的
pool|/puːl/|n.:池;v.:池化；汇集
pooling|/ˈpuːlɪŋ/|n.:池化（Pooling）
popular|/ˈpɒpjələ(r)/|adj.:广泛使用的；流行的
population|/ˌpɒpjuˈleɪʃn/|n.:总体（统计学）；种群
portion|/ˈpɔːʃn/|n.:部分；比例
pose|/pəʊz/|n.:位姿；姿态;v.:提出（问题）；构成
position|/pəˈzɪʃn/|n.:位置
positional|/pəˈzɪʃənl/|adj.:位置的（如位置编码）
positive|/ˈpɒzətɪv/|adj.:正的；正定的；阳性的；积极的
possess|/pəˈzes/|v.:具有；拥有
possibility|/ˌpɒsəˈbɪləti/|n.:可能性
possible|/ˈpɒsəbl/|adj.:可能的
posterior|/pɒˈstɪəriə(r)/|adj.:后验的;n.:后验分布
postulate|/ˈpɒstjuleɪt/|v.:假定;n.:公设；基本假定
potential|/pəˈtenʃl/|adj.:潜在的;n.:势；势能；潜力
power|/ˈpaʊə(r)/|n.:幂；功率；统计功效；算力
powerful|/ˈpaʊəfl/|adj.:强大的；表达能力强的
practical|/ˈpræktɪkl/|adj.:实用的；实际的
practice|/ˈpræktɪs/|n.:实践；惯例
practitioner|/prækˈtɪʃənə(r)/|n.:从业者；实践研究者
precede|/prɪˈsiːd/|v.:先于；在…之前
precise|/prɪˈsaɪs/|adj.:精确的；确切的
precision|/prɪˈsɪʒn/|n.:精度；查准率（Precision）；浮点数精度
preclude|/prɪˈkluːd/|v.:排除；妨碍
precondition|/ˌpriːkənˈdɪʃn/|n.:前提条件；预条件子
predict|/prɪˈdɪkt/|v.:预测
prediction|/prɪˈdɪkʃn/|n.:预测；预测结果
predictive|/prɪˈdɪktɪv/|adj.:预测性的
predictor|/prɪˈdɪktə(r)/|n.:预测器；预测变量
predominant|/prɪˈdɒmɪnənt/|adj.:占主导地位的
prefer|/prɪˈfɜː(r)/|v.:倾向于；偏好
preference|/ˈprefrəns/|n.:偏好（如偏好对齐）
prefix|/ˈpriːfɪks/|n.:前缀
preliminary|/prɪˈlɪmɪnəri/|adj.:初步的；预备的;n.:预备知识
premise|/ˈpremɪs/|n.:前提
prepare|/prɪˈpeə(r)/|v.:准备；预处理
preprocess|/ˌpriːˈprəʊses/|v.:预处理
prerequisite|/ˌpriːˈrekwɪzɪt/|n.:先决条件；前置知识
presence|/ˈprezns/|n.:存在（in the presence of 在存在…时）
present|/ˈpreznt/|adj.:当前的；存在的;v.:提出；展示
presentation|/ˌpreznˈteɪʃn/|n.:呈现；展示；表述
preserve|/prɪˈzɜːv/|v.:保留；保持（如保结构）
preset|/ˈpriːset/|n.:预设;adj.:预设的
pretrain|/ˌpriːˈtreɪn/|v.:预训练
pretrained|/ˌpriːˈtreɪnd/|adj.:预训练的
prevail|/prɪˈveɪl/|v.:盛行；占优
prevalent|/ˈprevələnt/|adj.:普遍的；盛行的
prevent|/prɪˈvent/|v.:防止；阻止
previous|/ˈpriːviəs/|adj.:先前的；上一版的
primarily|/praɪˈmerəli/|adv.:主要地
primary|/ˈpraɪməri/|adj.:主要的；首要的
primitive|/ˈprɪmɪtɪv/|n.:基元；原语;adj.:基础的
principal|/ˈprɪnsəpl/|adj.:主（如主成分分析 PCA）；主要的
principle|/ˈprɪnsəpl/|n.:原理；原则；定律
prior|/ˈpraɪə(r)/|n.:先验（先验分布/先验知识）;adj.:先前的
priority|/praɪˈɒrəti/|n.:优先级
privacy|/ˈprɪvəsi/|n.:隐私
private|/ˈpraɪvət/|adj.:私有的；隐私保护的
probabilistic|/ˌprɒbəbəˈlɪstɪk/|adj.:概率的
probability|/ˌprɒbəˈbɪləti/|n.:概率
probable|/ˈprɒbəbl/|adj.:很可能的
probe|/prəʊb/|n.:探针（线性探针）;v.:探测；探究
problem|/ˈprɒbləm/|n.:问题
problematic|/ˌprɒbləˈmætɪk/|adj.:成问题的；有缺陷的
procedure|/prəˈsiːdʒə(r)/|n.:流程；步骤；程序
proceed|/prəˈsiːd/|v.:继续进行；推进
process|/ˈprəʊses/|n.:过程；进程;v.:处理
processing|/ˈprəʊsesɪŋ/|n.:处理（如信号处理）
produce|/prəˈdjuːs/|v.:产生；生成
product|/ˈprɒdʌkt/|n.:乘积（内积/外积）；产物；产品
profile|/ˈprəʊfaɪl/|n.:配置文件；分布剖面;v.:性能分析
profiler|/ˈprəʊfaɪlə(r)/|n.:性能分析器
profiling|/ˈprəʊfaɪlɪŋ/|n.:性能分析；画像分析
profound|/prəˈfaʊnd/|adj.:深远的；深刻的
program|/ˈprəʊɡræm/|n.:程序；规划（线性规划）;v.:编程
programmer|/ˈprəʊɡræmə(r)/|n.:程序员
progress|/ˈprəʊɡres/|n.:进展；进度;v.:推进
progressive|/prəˈɡresɪv/|adj.:渐进式的
prohibit|/prəˈhɪbɪt/|v.:禁止；阻止
prohibitive|/prəˈhɪbətɪv/|adj.:（开销）高得令人却步的
project|/ˈprɒdʒekt/|n.:项目;v.:投影
projection|/prəˈdʒekʃn/|n.:投影
prominent|/ˈprɒmɪnənt/|adj.:突出的；显著的
promising|/ˈprɒmɪsɪŋ/|adj.:有前景的；效果可期的
promote|/prəˈməʊt/|v.:促进；提升
prompt|/prɒmpt/|n.:提示词（Prompt）;v.:提示；促使;adj.:即时的
prone|/prəʊn/|adj.:易于…的（prone to 容易出现）
proof|/pruːf/|n.:证明
propagate|/ˈprɒpəɡeɪt/|v.:传播
propagation|/ˌprɒpəˈɡeɪʃn/|n.:传播（前向/反向/波传播）
proper|/ˈprɒpə(r)/|adj.:恰当的；真（如真子集）
property|/ˈprɒpəti/|n.:性质；属性
proportion|/prəˈpɔːʃn/|n.:比例
proportional|/prəˈpɔːʃənl/|adj.:成比例的
proposal|/prəˈpəʊzl/|n.:提议；候选区域（region proposal）；方案
propose|/prəˈpəʊz/|v.:提出
proposition|/ˌprɒpəˈzɪʃn/|n.:命题
prose|/prəʊz/|n.:正文文本；散文
prospect|/ˈprɒspekt/|n.:前景；展望
protect|/prəˈtekt/|v.:保护
protocol|/ˈprəʊtəkɒl/|n.:协议；实验规程
prototype|/ˈprəʊtətaɪp/|n.:原型
prove|/pruːv/|v.:证明
provide|/prəˈvaɪd/|v.:提供
provider|/prəˈvaɪdə(r)/|n.:服务商；提供方
proximity|/prɒkˈsɪməti/|n.:邻近度；接近
proxy|/ˈprɒksi/|n.:代理；替代指标；代理服务器
prune|/pruːn/|v.:剪枝（模型剪枝）
pruning|/ˈpruːnɪŋ/|n.:剪枝
pseudo|/ˈsjuːdəʊ/|adj.:伪的（如伪标签 pseudo-label）
publish|/ˈpʌblɪʃ/|v.:发表；发布
pure|/pjʊə(r)/|adj.:纯的；纯粹的
purpose|/ˈpɜːpəs/|n.:目的；用途
pursue|/pəˈsjuː/|v.:追求；开展
quadratic|/kwɒˈdrætɪk/|adj.:二次的（二次规划/二次复杂度）
qualitative|/ˈkwɒlɪtətɪv/|adj.:定性的
quality|/ˈkwɒləti/|n.:质量
quantify|/ˈkwɒntɪfaɪ/|v.:量化；定量测定
quantitative|/ˈkwɒntɪtətɪv/|adj.:定量的
quantity|/ˈkwɒntəti/|n.:物理量；数量
quantization|/ˌkwɒntɪˈzeɪʃn/|n.:量化（模型低比特量化）
quantize|/ˈkwɒntaɪz/|v.:量化
quantum|/ˈkwɒntəm/|n.:量子;adj.:量子的
query|/ˈkwɪəri/|n.:查询（Query）;v.:查询
queue|/kjuː/|n.:队列;v.:排队
quick|/kwɪk/|adj.:快速的
quota|/ˈkwəʊtə/|n.:配额；额度
radial|/ˈreɪdiəl/|adj.:径向的
radiance|/ˈreɪdiəns/|n.:辐射亮度（如 NeRF 神经辐射场）
radiation|/ˌreɪdiˈeɪʃn/|n.:辐射
radius|/ˈreɪdiəs/|n.:半径
raise|/reɪz/|v.:提出；引发；提高
random|/ˈændəm/|adj.:随机的
range|/reɪndʒ/|n.:范围；值域；量程;v.:变化范围在
rank|/ræŋk/|n.:秩（矩阵的秩）；排名;v.:排序
rapid|/ˈræpɪd/|adj.:迅速的；快速的
rare|/reə(r)/|adj.:罕见的；稀疏出现的
rate|/reɪt/|n.:速率；率（学习率/错误率）
rather|/ˈrɑːðə(r)/|adv.:相当；而是（rather than 而不是）
ratio|/ˈreɪʃiəʊ/|n.:比率；比值
rationale|/ˌræʃəˈnɑːl/|n.:基本原理；理论依据
raw|/rɔː/|adj.:原始的（未处理的）
ray|/reɪ/|n.:光线；射线
reach|/riːtʃ/|v.:达到；抵达
read|/riːd/|v.:读取；阅读
readability|/ˌriːdəˈbɪləti/|n.:可读性
reader|/ˈriːdə(r)/|n.:读者；阅读器
ready|/ˈredi/|adj.:就绪的
real|/rɪəl/|adj.:真实的；实数的
real-time|/ˌrɪəl ˈtaɪm/|adj.:实时的
realistic|/ˌrɪəˈlɪstɪk/|adj.:逼真的；切合实际的
realize|/ˈrɪəlaɪz/|v.:实现；意识到
reason|/ˈriːzn/|n.:原因；理由;v.:推理
reasonable|/ˈriːznəbl/|adj.:合理的
reasoning|/ˈriːzənɪŋ/|n.:推理（逻辑推理）
recall|/rɪˈkɔːl/|n.:召回率（Recall）；查全率;v.:回顾；回想
receive|/rɪˈsiːv/|v.:接收
recent|/ˈriːsnt/|adj.:最近的；近期的
receptive|/rɪˈseptɪv/|adj.:感受的（receptive field 感受野）
recognition|/ˌrekəɡˈnɪʃn/|n.:识别
recognize|/ˈrekəɡnaɪz/|v.:识别；认出；承认
recommend|/ˌrekəˈmend/|v.:推荐；建议
reconcile|/ˈrekənsaɪl/|v.:调和；使一致
reconstruct|/ˌriːkənˈstrʌkt/|v.:重建；重构
reconstruction|/ˌriːkənˈstrʌkʃn/|n.:重建；三维/图像重建
record|/ˈrekɔːd/|n.:记录;v.:记录
recover|/rɪˈkʌvə(r)/|v.:恢复；还原
recovery|/rɪˈkʌvəri/|n.:恢复；重建还原
recurrent|/rɪˈkʌrənt/|adj.:循环的（如循环神经网络）
recursion|/rɪˈkɜːʃn/|n.:递归
recursive|/rɪˈkɜːsɪv/|adj.:递归的
reduce|/rɪˈdjuːs/|v.:减少；降低；归约
reduction|/rɪˈdʌkʃn/|n.:降维；缩减；归约
redundancy|/rɪˈdʌndənsi/|n.:冗余
redundant|/rɪˈdʌndənt/|adj.:冗余的
refer|/rɪˈfɜː(r)/|v.:指代；参考；参见
reference|/ˈrefrəns/|n.:参考文献；参考基准
refine|/rɪˈfaɪn/|v.:精化；细化；微调改进
refinement|/rɪˈfaɪnmənt/|n.:精化；细化修正
reflect|/rɪˈflekt/|v.:反映；反射
reflection|/rɪˈflekʃn/|n.:反射；反映
refraction|/rɪˈfrækʃn/|n.:折射
refrain|/rɪˈfreɪn/|v.:避免；克制
refresh|/rɪˈfreʃ/|v.:刷新；更新
regard|/rɪˈɡɑːd/|v.:视作;n.:方面（with regard to 关于）
regardless|/rɪˈɡɑːdləs/|adv.:无论；不管（regardless of）
regime|/reɪˈʒiːm/|n.:机制；状态区间；工况范围
region|/ˈriːdʒən/|n.:区域；选区
register|/ˈredʒɪstə(r)/|v.:配准（图像配准）；注册;n.:寄存器
registration|/ˌredʒɪˈstreɪʃn/|n.:配准；对齐注册
regress|/rɪˈɡres/|v.:回归预测；退步
regression|/rɪˈɡreʃn/|n.:回归
regular|/ˈreɡjələ(r)/|adj.:规则的；正则的；常规的
regularity|/ˌreɡjuˈlærəti/|n.:规律性；正则性
regularization|/ˌreɡjələraɪˈzeɪʃn/|n.:正则化
regularize|/ˈreɡjələraɪz/|v.:正则化
regulate|/ˈreɡjuleɪt/|v.:调节；调控
reinforce|/ˌriːɪnˈfɔːs/|v.:强化；增强
reinforcement|/ˌriːɪnˈfɔːsmənt/|n.:强化（强化学习）
reject|/rɪˈdʒekt/|v.:拒绝；剔除
relate|/rɪˈleɪt/|v.:关联；涉及
related|/rɪˈleɪtɪd/|adj.:相关的（related work 相关工作）
relation|/rɪˈleɪʃn/|n.:关系；关联
relationship|/rɪˈleɪʃnʃɪp/|n.:关系
relative|/ˈrelətɪv/|adj.:相对的
relax|/rɪˈlæks/|v.:松弛（凸松弛）；放宽（假设）
relaxation|/ˌriːlækˈseɪʃn/|n.:松弛；弛豫
release|/rɪˈliːs/|v.:发布；释放;n.:发布版本
relevance|/ˈreləvəns/|n.:相关性
relevant|/ˈreləvənt/|adj.:相关的
reliable|/rɪˈlaɪəbl/|adj.:可靠的
reliability|/rɪˌlaɪəˈbɪləti/|n.:可靠性
relieve|/rɪˈliːv/|v.:缓解；减轻
rely|/rɪˈlaɪ/|v.:依赖（rely on）
remain|/rɪˈmeɪn/|v.:保持；仍然是；剩余
remainder|/rɪˈmeɪndə(r)/|n.:余项；余数；其余部分
remarkable|/rɪˈmɑːkəbl/|adj.:显著的；卓越的
remedy|/ˈremədi/|n.:补救办法;v.:修正；解决
remember|/rɪˈmembə(r)/|v.:记住；保留
remote|/rɪˈməʊt/|adj.:远程的；遥感的（remote sensing）
removal|/rɪˈmuːvl/|n.:去除；移除
remove|/rɪˈmuːv/|v.:移除；消除
render|/ˈrendə(r)/|v.:渲染；使得
rendering|/ˈrendərɪŋ/|n.:渲染
reparameterize|/ˌriːpəˈræmɪtəraɪz/|v.:重参数化
repeat|/rɪˈpiːt/|v.:重复
replace|/rɪˈpleɪs/|v.:替换；取代
replacement|/rɪˈpleɪsmənt/|n.:替换；放回（with replacement）
replicate|/ˈreplɪkeɪt/|v.:复现；复制
reply|/rɪˈplaɪ/|n.:响应；回复;v.:回复
report|/rɪˈpɔːt/|v.:报告；汇报;n.:报告
repository|/rɪˈpɒzətri/|n.:代码仓库；存储库
represent|/ˌreprɪˈzent/|v.:表示；表征；代表
representation|/ˌreprɪzenˈteɪʃn/|n.:表征；表示
representative|/ˌreprɪˈzentətɪv/|adj.:有代表性的;n.:代表样本
reproduce|/ˌriːprəˈdjuːs/|v.:复现；再现
reproducibility|/ˌriːprəˌdjuːsəˈbɪləti/|n.:可复现性
reproducible|/ˌriːprəˈdjuːsəbl/|adj.:可复现的
request|/rɪˈkwest/|n.:请求;v.:请求
require|/rɪˈkwaɪə(r)/|v.:需要；要求
requirement|/rɪˈkwaɪəmənt/|n.:要求；需求
research|/rɪˈsɜːtʃ/|n.:研究；科研;v.:研究
researcher|/rɪˈsɜːtʃə(r)/|n.:研究人员；研究者
resemble|/rɪˈzembl/|v.:类似于；像
reserve|/rɪˈzɜːv/|v.:保留；预留
residual|/rɪˈzɪdʒuəl/|n.:残差;adj.:残差的
resilience|/rɪˈzɪliəns/|n.:韧性；容错恢复力
resist|/rɪˈzɪst/|v.:抵抗；抗（抗噪/抗攻击）
resolution|/ˌrezəˈluːʃn/|n.:分辨率；解析度；解决
resolve|/rɪˈzɒlv/|v.:解决；分辨；解析
resort|/rɪˈzɔːt/|v.:诉诸；求助于（resort to）
resource|/rɪˈsɔːs/|n.:资源
respect|/rɪˈspekt/|n.:方面（with respect to 关于/对…求导）;v.:遵守
respective|/rɪˈspektɪv/|adj.:各自的
respectively|/rɪˈspektɪvli/|adv.:分别地
respond|/rɪˈspɒnd/|v.:响应
response|/rɪˈspɒns/|n.:响应；返回结果
restore|/rɪˈstɔː(r)/|v.:恢复；复原（图像复原）
restoration|/ˌrestəˈreɪʃn/|n.:复原；恢复
restrict|/rɪˈstrɪkt/|v.:限制；约束
restriction|/rɪˈstrɪkʃn/|n.:限制；约束条件
result|/rɪˈzʌlt/|n.:结果;v.:导致（result in）；源于（result from）
resume|/rɪˈzjuːm/|v.:恢复继续；接着进行
retain|/rɪˈteɪn/|v.:保留；保持
retrieval|/rɪˈtriːvl/|n.:检索（如 RAG 检索增强）
retrieve|/rɪˈtriːv/|v.:检索；取回
retry|/ˌriːˈtraɪ/|v.:重试;n.:重试
return|/rɪˈtɜːn/|v.:返回;n.:回报（强化学习累计回报）
reveal|/rɪˈviːl/|v.:揭示；表明
reverse|/rɪˈvɜːs/|v.:反转；逆向;adj.:反向的
review|/rɪˈvjuː/|n.:综述；审稿；核对;v.:审阅；核对
revise|/rɪˈvaɪz/|v.:修订；修正
revision|/rɪˈvɪʒn/|n.:修订版；校订
reward|/rɪˈwɔːd/|n.:奖励（奖励函数）
rich|/rɪtʃ/|adj.:丰富的
ridge|/rɪdʒ/|n.:岭（如岭回归 ridge regression）
rigorous|/ˈrɪɡərəs/|adj.:严谨的；严格的
risk|/rɪsk/|n.:风险（经验风险/结构风险）
robust|/rəʊˈbʌst/|adj.:鲁棒的；稳健的
robustness|/rəʊˈbʌstnəs/|n.:鲁棒性；稳健性
role|/rəʊl/|n.:作用；角色
root|/ruːt/|n.:根；根节点
rotate|/rəʊˈteɪt/|v.:旋转
rotation|/rəʊˈteɪʃn/|n.:旋转
rough|/rʌf/|adj.:粗略的；粗糙的
round|/raʊnd/|v.:四舍五入；取整;n.:轮次
route|/ruːt/|n.:路由；路径;v.:路由分发
routine|/ruːˈtiːn/|n.:例程；常规流程;adj.:常规的
row|/rəʊ/|n.:行
rule|/ruːl/|n.:规则；法则（如链式法则 chain rule）
run|/rʌn/|v.:运行；执行;n.:运行实验
runtime|/ˈrʌntaɪm/|n.:运行时；运行耗时
saddle|/ˈsædl/|n.:鞍点（saddle point）
safe|/seɪf/|adj.:安全的
safety|/ˈseɪfti/|n.:安全性
saliency|/ˈseɪliənsi/|n.:显著性（显著性图）
salient|/ˈseɪliənt/|adj.:显著的；突出的
sample|/ˈsɑːmpl/|n.:样本;v.:采样
sampling|/ˈsɑːmplɪŋ/|n.:采样
satisfy|/ˈsætɪsfaɪ/|v.:满足（方程或条件）
saturate|/ˈsætʃəreɪt/|v.:饱和
saturation|/ˌsætʃəˈreɪʃn/|n.:饱和度；饱和现象
save|/seɪv/|v.:保存；节省
scalar|/ˈskeɪlə(r)/|n.:标量;adj.:标量的
scale|/skeɪl/|n.:尺度；规模;v.:缩放；扩展规模
scaling|/ˈskeɪlɪŋ/|n.:缩放；规模扩展
scan|/skæn/|v.:扫描;n.:扫描
scarce|/skeəs/|adj.:稀缺的（数据稀缺）
scarcity|/ˈskeəsəti/|n.:稀缺性
scatter|/ˈskætə(r)/|v.:散射；分散;n.:散点（scatter plot）
scattering|/ˈskætərɪŋ/|n.:散射
scenario|/səˈnɑːriəʊ/|n.:场景；情形
scene|/siːn/|n.:场景
schedule|/ˈʃedjuːl/|n.:调度策略（学习率调度）;v.:调度；安排
scheduler|/ˈʃedjuːlə(r)/|n.:调度器
schema|/ˈskiːmə/|n.:模式；结构定义
scheme|/skiːm/|n.:方案；格式（差分格式）
science|/ˈsaɪəns/|n.:科学
scientific|/ˌsaɪənˈtɪfɪk/|adj.:科学的；科研的
scope|/skəʊp/|n.:范围；作用域
score|/skɔː(r)/|n.:得分；分数函数（score function）;v.:评分
scratch|/skrætʃ/|n.:从零开始（from scratch）
screen|/skriːn/|n.:屏幕;v.:筛选
script|/skrɪpt/|n.:脚本；文字体系
search|/sɜːtʃ/|n.:搜索；检索;v.:搜索
second-order|/ˌsekənd ˈɔːdə(r)/|adj.:二阶的
section|/ˈsekʃn/|n.:章节；小节；截面
secure|/sɪˈkjʊə(r)/|adj.:安全的;v.:确保
security|/sɪˈkjʊərəti/|n.:安全性
seed|/siːd/|n.:随机种子（random seed）
seek|/siːk/|v.:寻求；旨在
seem|/siːm/|v.:似乎；显得
segment|/ˈseɡmənt/|n.:片段；分段;v.:分割
segmentation|/ˌseɡmenˈteɪʃn/|n.:分割（语义/实例分割）
select|/sɪˈlekt/|v.:选择；选取
selection|/sɪˈlekʃn/|n.:选择；选区；特征选择
selective|/sɪˈlektɪv/|adj.:选择性的
self-attention|/ˌself əˈtenʃn/|n.:自注意力机制
self-supervised|/ˌself ˈsuːpəvaɪzd/|adj.:自监督的
semantic|/sɪˈmæntɪk/|adj.:语义的
semantics|/sɪˈmæntɪks/|n.:语义
semi-supervised|/ˌsemi ˈsuːpəvaɪzd/|adj.:半监督的
send|/send/|v.:发送
sense|/sens/|n.:词义；感官；意义;v.:传感；感知
sensing|/ˈsensɪŋ/|n.:传感；感知（如压缩感知 compressed sensing）
sensitive|/ˈsensətɪv/|adj.:敏感的
sensitivity|/ˌsensəˈtɪvəti/|n.:敏感度；灵敏度
sensor|/ˈsensə(r)/|n.:传感器
sentence|/ˈsentəns/|n.:句子
separate|/ˈseprət/|adj.:独立的；分开的;v.:分离
separation|/ˌsepəˈreɪʃn/|n.:分离
sequence|/ˈsiːkwəns/|n.:序列
sequential|/sɪˈkwenʃl/|adj.:顺序的；序列的
series|/ˈsɪəriːz/|n.:级数；时间序列；系列
serve|/sɜːv/|v.:充当（serve as）；提供推理服务
server|/ˈsɜːvə(r)/|n.:服务器
service|/ˈsɜːvɪs/|n.:服务
session|/ˈseʃn/|n.:会话
set|/set/|n.:集合；数据集;v.:设置；设定
setting|/ˈsetɪŋ/|n.:实验设定；场景；设置项
settle|/ˈsetl/|v.:解决；稳定下来
setup|/ˈsetʌp/|n.:实验配置；初始设置
severe|/sɪˈvɪə(r)/|adj.:严重的
shade|/ʃeɪd/|n.:阴影；色调;v.:着色
shadow|/ˈʃædəʊ/|n.:阴影
shallow|/ˈʃæləʊ/|adj.:浅层的
shape|/ʃeɪp/|n.:形状；张量维度形状;v.:塑造
share|/ʃeə(r)/|v.:共享（权重共享）;n.:份额
sharp|/ʃɑːp/|adj.:清晰的；尖锐的
shift|/ʃɪft/|n.:偏移（分布偏移 distribution shift）；位移;v.:平移；转换
short|/ʃɔːt/|adj.:短的；简短的
shortcoming|/ˈʃɔːtkʌmɪŋ/|n.:缺点；不足
shortcut|/ˈʃɔːtkʌt/|n.:捷径连接；快捷键
show|/ʃəʊ/|v.:表明；展示；证明
shrink|/ʃrɪŋk/|v.:收缩；缩减
shuffle|/ˈʃʌfl/|v.:随机打乱
side|/saɪd/|n.:侧；边
sidebar|/ˈsaɪdbɑː(r)/|n.:侧边栏
sign|/saɪn/|n.:符号；正负号;v.:签名
signal|/ˈsɪɡnəl/|n.:信号
signature|/ˈsɪɡnətʃə(r)/|n.:特征签名；函数签名
significance|/sɪɡˈnɪfɪkəns/|n.:显著性（统计显著性）；重要意义
significant|/sɪɡˈnɪfɪkənt/|adj.:显著的；重要的
significantly|/sɪɡˈnɪfɪkəntli/|adv.:显著地
similar|/ˈsɪmələ(r)/|adj.:相似的；类似的
similarity|/ˌsɪməˈlærəti/|n.:相似度；相似性
simple|/ˈsɪmpl/|adj.:简单的；简洁的
simplicity|/sɪmˈplɪsəti/|n.:简洁性
simplify|/ˈsɪmplɪfaɪ/|v.:简化
simulate|/ˈsɪmjuleɪt/|v.:仿真；模拟
simulation|/ˌsɪmjuˈleɪʃn/|n.:仿真；数值模拟
simultaneous|/ˌsɪmlˈteɪniəs/|adj.:同时的；联立的
simultaneously|/ˌsɪmlˈteɪniəsli/|adv.:同时地
single|/ˈsɪŋɡl/|adj.:单一的；单个的
singular|/ˈsɪŋɡjələ(r)/|adj.:奇异的（如奇异值 SVD）；单数的
singularity|/ˌsɪŋɡjuˈlærəti/|n.:奇点；奇异性
site|/saɪt/|n.:站点；位点
situation|/ˌsɪtʃuˈeɪʃn/|n.:情况；局面
size|/saɪz/|n.:大小；尺寸；规模
skew|/skjuː/|n.:偏斜；偏度;v.:使偏斜
skip|/skɪp/|v.:跳过（跳跃连接 skip connection）
slight|/slaɪt/|adj.:轻微的；微小的
slope|/sləʊp/|n.:斜率
slow|/sləʊ/|adj.:缓慢的
small|/smɔːl/|adj.:小的
smooth|/smuːð/|adj.:平滑的；光滑的;v.:平滑处理
smoothness|/ˈsmuːðnəs/|n.:光滑性；平滑度
snapshot|/ˈsnæpʃɒt/|n.:快照
softmax|/ˈsɒftmæks/|n.:归一化指数函数（Softmax）
software|/ˈsɒftweə(r)/|n.:软件
solely|/ˈsəʊlli/|adv.:仅仅；完全地
solid|/ˈsɒlɪd/|adj.:扎实的；实线的；固体的
solution|/səˈluːʃn/|n.:解；解决方案
solve|/sɒlv/|v.:求解；解决
solver|/ˈsɒlvə(r)/|n.:求解器
sophisticated|/səˈfɪstɪkeɪtɪd/|adj.:精密复杂的；高阶的
sort|/sɔːt/|v.:排序;n.:种类
sound|/saʊnd/|adj.:可靠的；逻辑严密的;n.:声音
source|/sɔːs/|n.:源（源域/源语言/光源）；源码
space|/speɪs/|n.:空间（特征空间/向量空间）
span|/spæn/|v.:张成（线性空间）；横跨;n.:跨度；片段
sparse|/spɑːs/|adj.:稀疏的
sparsity|/ˈspɑːsəti/|n.:稀疏性；稀疏度
spatial|/ˈspeɪʃl/|adj.:空间的
spatially|/ˈspeɪʃəli/|adv.:在空间上
speaker|/ˈspiːkə(r)/|n.:说话人；扬声器
specific|/spəˈsɪfɪk/|adj.:特定的；具体的
specifically|/spəˈsɪfɪkli/|adv.:具体而言
specification|/ˌspesɪfɪˈkeɪʃn/|n.:规范；规格说明
specify|/ˈspesɪfaɪ/|v.:指定；明确规定
spectral|/ˈspektrəl/|adj.:谱的（谱分析/光谱的）
spectrum|/ˈspektrəm/|n.:谱；光谱；频谱
speech|/spiːtʃ/|n.:语音
speed|/spiːd/|n.:速度
speedup|/ˈspiːdʌp/|n.:加速比；加速
sphere|/sfɪə(r)/|n.:球面；球体
spherical|/ˈsferɪkl/|adj.:球面的；球坐标的
split|/splɪt/|v.:划分（数据集划分）；拆分;n.:划分
spurious|/ˈspjʊəriəs/|adj.:虚假的（如伪相关 spurious correlation）
square|/skweə(r)/|n.:平方；正方形;adj.:平方的；方阵的
stability|/stəˈbɪləti/|n.:稳定性
stabilize|/ˈsteɪbəlaɪz/|v.:使稳定
stable|/ˈsteɪbl/|adj.:稳定的
stack|/stæk/|v.:堆叠;n.:栈；堆叠层
stage|/steɪdʒ/|n.:阶段
standard|/ˈstændəd/|adj.:标准的;n.:标准
standardize|/ˈstændədaɪz/|v.:标准化
start|/stɑːt/|v.:开始；启动;n.:起点
state|/steɪt/|n.:状态;v.:陈述；指出
state-of-the-art|/ˌsteɪt əv ði ˈɑːt/|adj.:当前最先进的（SOTA）
statement|/ˈsteɪtmənt/|n.:陈述；命题；语句
static|/ˈstætɪk/|adj.:静态的
stationary|/ˈsteɪʃənri/|adj.:平稳的；驻点的（stationary point）
statistic|/stəˈtɪstɪk/|n.:统计量
statistical|/stəˈtɪstɪkl/|adj.:统计的；统计学的
status|/ˈsteɪtəs/|n.:状态
steady|/ˈstedi/|adj.:稳态的；稳定的
stem|/stem/|v.:源于（stem from）;n.:词干；主干
step|/step/|n.:步；时间步；步长
stochastic|/stəˈkæstɪk/|adj.:随机的（如随机梯度下降 SGD）
stop|/stɒp/|v.:停止（早停 early stopping）
storage|/ˈstɔːrɪdʒ/|n.:存储
store|/stɔː(r)/|v.:存储；保存
straightforward|/ˌstreɪtˈfɔːwəd/|adj.:直接明了的；简单的
strategy|/ˈstrætədʒi/|n.:策略；方案
stream|/striːm/|n.:数据流；流式传输;v.:流式输出
streaming|/ˈstriːmɪŋ/|n.:流式传输;adj.:流式的
strength|/streŋθ/|n.:强度；优势
strengthen|/ˈstreŋθn/|v.:增强；强化
strict|/strɪkt/|adj.:严格的
stride|/straɪd/|n.:步幅（卷积步长）
strike|/straɪk/|v.:达成（strike a balance 取得平衡）
string|/strɪŋ/|n.:字符串
stringent|/ˈstrɪndʒənt/|adj.:严苛的；严格的
strip|/strɪp/|v.:剥离；去除
strong|/strɒŋ/|adj.:强的；显著的
structural|/ˈstrʌktʃərəl/|adj.:结构的；结构化的
structure|/ˈstrʌktʃə(r)/|n.:结构;v.:组织；构造
structured|/ˈstrʌktʃəd/|adj.:结构化的
study|/ˈstʌdi/|n.:研究;v.:研究
style|/staɪl/|n.:风格
subgradient|/ˌsʌbˈɡreɪdiənt/|n.:次梯度
subject|/ˈsʌbdʒɪkt/|adj.:受制于（subject to 满足约束）;n.:主题；受试者
suboptimal|/ˌsʌbˈɒptɪməl/|adj.:次优的
subsequent|/ˈsʌbsɪkwənt/|adj.:随后的；后续的
subset|/ˈsʌbset/|n.:子集
subspace|/ˈsʌbspeɪs/|n.:子空间
substantial|/səbˈstænʃl/|adj.:大幅的；实质性的；显著的
substantially|/səbˈstænʃəli/|adv.:大幅地；显著地
substitute|/ˈsʌbstɪtjuːt/|v.:代入；替换;n.:替代物
subtle|/ˈsʌtl/|adj.:微妙的；细微的
subtract|/səbˈtrækt/|v.:减去；做差
succeed|/səkˈsiːd/|v.:成功；接续
success|/səkˈses/|n.:成功
successful|/səkˈsesfl/|adj.:成功的
successive|/səkˈsesɪv/|adj.:连续的；逐次的
suffer|/ˈsʌfə(r)/|v.:受困于（suffer from 存在…问题）
sufficient|/səˈfɪʃnt/|adj.:充分的（充分条件）
suffix|/ˈsʌfɪks/|n.:后缀
suggest|/səˈdʒest/|v.:表明；建议；提出
suitable|/ˈsuːtəbl/|adj.:合适的；适用的
sum|/sʌm/|n.:和；求和;v.:求和
summarize|/ˈsʌməraɪz/|v.:总结；概括
summary|/ˈsʌməri/|n.:摘要；总结；汇总
super-resolution|/ˌsuːpə rezəˈluːʃn/|n.:超分辨率
superior|/suːˈpɪəriə(r)/|adj.:更优的；优越的
supervise|/ˈsuːpəvaɪz/|v.:监督
supervised|/ˈsuːpəvaɪzd/|adj.:有监督的
supervision|/ˌsuːpəˈvɪʒn/|n.:监督信号；监督
supplement|/ˈsʌplɪment/|n.:补充材料;v.:补充
supplementary|/ˌsʌplɪˈmentri/|adj.:补充的（补充材料）
supply|/səˈplaɪ/|v.:提供;n.:供给
support|/səˈpɔːt/|v.:支持；支撑;n.:支撑集（support set）；支持
suppose|/səˈpəʊz/|v.:假设；设
suppress|/səˈpres/|v.:抑制（如非极大值抑制 NMS）
suppression|/səˈpreʃn/|n.:抑制
surface|/ˈsɜːfɪs/|n.:表面；曲面;v.:显现；呈现
surpass|/səˈpɑːs/|v.:超越；优于
surrogate|/ˈsʌrəɡət/|n.:代理模型；替代损失;adj.:代理的
survey|/ˈsɜːveɪ/|n.:综述；调查;v.:综述；审视
susceptible|/səˈseptəbl/|adj.:易受影响的
sustain|/səˈsteɪn/|v.:维持；保持
sustainable|/səˈsteɪnəbl/|adj.:可持续的
swap|/swɒp/|v.:交换
sweep|/swiːp/|n.:超参扫描（hyperparameter sweep）;v.:扫描
switch|/swɪtʃ/|v.:切换;n.:开关；切换
symbol|/ˈsɪmbl/|n.:符号
symbolic|/sɪmˈbɒlɪk/|adj.:符号的（符号推理）
symmetric|/sɪˈmetrɪk/|adj.:对称的
symmetry|/ˈsɪmətri/|n.:对称性
synchronize|/ˈsɪŋkrənaɪz/|v.:同步
synchronous|/ˈsɪŋkrənəs/|adj.:同步的
synergy|/ˈsɪnədʒi/|n.:协同效应
synthesis|/ˈsɪnθəsɪs/|n.:合成；综合
synthesize|/ˈsɪnθəsaɪz/|v.:合成
synthetic|/sɪnˈθetɪk/|adj.:合成的（合成数据）
system|/ˈsɪstəm/|n.:系统；方程组
systematic|/ˌsɪstəˈmætɪk/|adj.:系统的；系统性的
table|/ˈteɪbl/|n.:表格
tackle|/ˈtækl/|v.:解决；应对（难题）
tag|/tæɡ/|n.:标签;v.:标记
tail|/teɪl/|n.:尾部（如长尾分布 long-tail）
tailor|/ˈteɪlə(r)/|v.:专门定制；针对…设计
take|/teɪk/|v.:取（取值）；采用；花费
tangent|/ˈtændʒənt/|n.:切线；正切;adj.:相切的
target|/ˈtɑːɡɪt/|n.:目标（目标域/目标语言）;v.:针对
task|/tɑːsk/|n.:任务
taxonomy|/tækˈsɒnəmi/|n.:分类体系
technique|/tekˈniːk/|n.:技术；方法
technology|/tekˈnɒlədʒi/|n.:技术
telemetry|/təˈlemətri/|n.:遥测；数据回传
temperature|/ˈtemprətʃə(r)/|n.:温度（采样温度系数）
template|/ˈtempleɪt/|n.:模板
temporal|/ˈtempərəl/|adj.:时间的；时序的
temporary|/ˈtemprəri/|adj.:临时的
tend|/tend/|v.:趋向于；往往
tendency|/ˈtendənsi/|n.:趋势；倾向
tensor|/ˈtensə(r)/|n.:张量
term|/tɜːm/|n.:项（公式项）；术语；期限;v.:称为
terminal|/ˈtɜːmɪnl/|adj.:终端的；终止的;n.:终端
terminate|/ˈtɜːmɪneɪt/|v.:终止；收敛停止
terminology|/ˌtɜːmɪˈnɒlədʒi/|n.:术语；专业词汇
test|/test/|n.:测试;v.:测试；检验
text|/tekst/|n.:文本；正文
textual|/ˈtekstʃuəl/|adj.:文本的
texture|/ˈtekstʃə(r)/|n.:纹理
theorem|/ˈθɪərəm/|n.:定理
theoretical|/ˌθɪəˈretɪkl/|adj.:理论的；理论上的
theory|/ˈθɪəri/|n.:理论
thereby|/ˌðeəˈbaɪ/|adv.:从而；因此
therefore|/ˈðeəfɔː(r)/|adv.:因此；所以
thermal|/ˈθɜːml/|adj.:热的；热学的
thesis|/ˈθiːsɪs/|n.:学位论文；论点
thorough|/ˈθʌrə/|adj.:彻底的；详尽的
though|/ðəʊ/|conj.:虽然；尽管;adv.:然而
thought|/θɔːt/|n.:思考；思维（chain of thought 思维链）
thread|/θred/|n.:线程；脉络
threshold|/ˈθreʃhəʊld/|n.:阈值
throughput|/ˈθruːpʊt/|n.:吞吐量
thus|/ðʌs/|adv.:因此；从而
tight|/taɪt/|adj.:紧致的（紧界 tight bound）；紧密的
tile|/taɪl/|n.:分块瓦片;v.:平铺分块
time|/taɪm/|n.:时间；次数
tiny|/ˈtaɪni/|adj.:微小的；极轻量的
title|/ˈtaɪtl/|n.:标题
token|/ˈtəʊkən/|n.:词元（Token）；标记；令牌
tokenize|/ˈtəʊkənaɪz/|v.:分词；词元化
tokenizer|/ˈtəʊkənaɪzə(r)/|n.:分词器
tolerance|/ˈtɒlərəns/|n.:容差；容错度
tolerant|/ˈtɒlərənt/|adj.:容错的
tool|/tuːl/|n.:工具
top|/tɒp/|adj.:顶部的；前 K 个（top-k）;n.:顶部
topic|/ˈtɒpɪk/|n.:主题；课题
topological|/ˌtɒpəˈlɒdʒɪkl/|adj.:拓扑的
topology|/təˈpɒlədʒi/|n.:拓扑结构；拓扑学
total|/ˈtəʊtl/|adj.:总的；全（如全变分 total variation）;n.:总和
toward|/təˈwɔːd/|prep.:朝向；致力于
trace|/treɪs/|n.:迹（矩阵的迹）；轨迹；追踪记录;v.:追踪
track|/træk/|v.:跟踪；追踪;n.:轨道；赛道
tractable|/ˈtræktəbl/|adj.:易处理的；可计算的
trade-off|/ˈtreɪd ɒf/|n.:权衡；折中
tradeoff|/ˈtreɪdɒf/|n.:权衡；折中
traditional|/trəˈdɪʃənl/|adj.:传统的
traffic|/ˈtræfɪk/|n.:流量；通信量
trajectory|/trəˈdʒektəri/|n.:轨迹
transaction|/trænˈzækʃn/|n.:事务
transfer|/trænsˈfɜː(r)/|v.:迁移；传递;n.:迁移（迁移学习）
transferable|/trænsˈfɜːrəbl/|adj.:可迁移的
transform|/trænsˈfɔːm/|v.:变换；转换;n.:变换
transformation|/ˌtrænsfəˈmeɪʃn/|n.:变换
transformer|/trænsˈfɔːmə(r)/|n.:变换器模型（Transformer）；变压器
transient|/ˈtrænziənt/|adj.:瞬态的；临时的
transition|/trænˈzɪʃn/|n.:转移（状态转移）；过渡;v.:过渡
translate|/trænzˈleɪt/|v.:翻译；平移
translation|/trænzˈleɪʃn/|n.:翻译；译文；平移
translator|/trænzˈleɪtə(r)/|n.:翻译器；译者
transmission|/trænzˈmɪʃn/|n.:透射；传输
transmit|/trænzˈmɪt/|v.:传输；透射；发送
transparency|/trænsˈpærənsi/|n.:透明度
transparent|/trænsˈpærənt/|adj.:透明的
transpose|/trænsˈpəʊz/|v.:转置;n.:转置矩阵
traverse|/ˈtrævɜːs/|v.:遍历；穿过
treat|/triːt/|v.:视作；处理
treatment|/ˈtriːtmənt/|n.:处理方式；实验处理组
tree|/triː/|n.:树（树结构）
trend|/trend/|n.:趋势
trial|/ˈtraɪəl/|n.:试验；尝试次数
triangle|/ˈtraɪæŋɡl/|n.:三角形
trigger|/ˈtrɪɡə(r)/|v.:触发;n.:触发器；触发按钮
trim|/trɪm/|v.:修剪；去除首尾空白
trivial|/ˈtrɪviəl/|adj.:平凡的（平凡解）；微不足道的
true|/truː/|adj.:真实的；真的
truncate|/trʌŋˈkeɪt/|v.:截断
truncation|/trʌŋˈkeɪʃn/|n.:截断（截断误差）
trust|/trʌst/|n.:信任（信赖域 trust region）;v.:信任
truth|/truːθ/|n.:真值（ground truth）；真理
tune|/tjuːn/|v.:调优；调节（调参）
tuple|/ˈtʌpl/|n.:元组
turn|/tɜːn/|v.:转变；轮流;n.:轮次
two-stage|/ˌtuː ˈsteɪdʒ/|adj.:两阶段的
type|/taɪp/|n.:类型
typical|/ˈtɪpɪkl/|adj.:典型的
typically|/ˈtɪpɪkli/|adv.:通常；一般而言
ubiquitous|/juːˈbɪkwɪtəs/|adj.:无处不在的；普遍存在的
ultimate|/ˈʌltɪmət/|adj.:最终的；根本的
ultimately|/ˈʌltɪmətli/|adv.:归根结底；最终
unable|/ʌnˈeɪbl/|adj.:无法的
unanimous|/juˈnænɪməs/|adj.:一致的
unbiased|/ʌnˈbaɪəst/|adj.:无偏的（无偏估计）
uncertain|/ʌnˈsɜːtn/|adj.:不确定的
uncertainty|/ʌnˈsɜːtnti/|n.:不确定性；不确定度
unchanged|/ʌnˈtʃeɪndʒd/|adj.:未改变的；保持不变的
uncover|/ʌnˈkʌvə(r)/|v.:揭示；发现
underestimate|/ˌʌndərˈestɪmeɪt/|v.:低估
undergo|/ˌʌndəˈɡəʊ/|v.:经历；经受
underlie|/ˌʌndəˈlaɪ/|v.:构成…的基础
underlying|/ˌʌndəˈlaɪɪŋ/|adj.:潜在的；底层的；根本的
undermine|/ˌʌndəˈmaɪn/|v.:削弱；损害
understand|/ˌʌndəˈstænd/|v.:理解
understanding|/ˌʌndəˈstændɪŋ/|n.:理解
undertake|/ˌʌndəˈteɪk/|v.:承担；开展
undesirable|/ˌʌndɪˈzaɪərəbl/|adj.:不理想的；不良的
unexplored|/ˌʌnɪkˈsplɔːd/|adj.:尚未探索的
unified|/ˈjuːnɪfaɪd/|adj.:统一的
uniform|/ˈjuːnɪfɔːm/|adj.:均匀的（均匀分布）；一致的
unify|/ˈjuːnɪfaɪ/|v.:统一
unique|/juˈniːk/|adj.:唯一的（唯一解）；独特的
uniqueness|/juˈniːknəs/|n.:唯一性
unit|/ˈjuːnɪt/|n.:单元；单位
unitary|/ˈjuːnɪtri/|adj.:酉的（酉矩阵）；单位的
universal|/ˌjuːnɪˈvɜːsl/|adj.:通用的；普适的（万能逼近定理）
unknown|/ˌʌnˈnəʊn/|adj.:未知的;n.:未知数
unlike|/ˌʌnˈlaɪk/|prep.:与…不同
unlikely|/ʌnˈlaɪkli/|adj.:不太可能的
unlimited|/ʌnˈlɪmɪtɪd/|adj.:无限的；不限额的
unlock|/ʌnˈlɒk/|v.:解锁；释放
unnecessary|/ʌnˈnesəsəri/|adj.:不必要的
unprecedented|/ʌnˈpresɪdentɪd/|adj.:前所未有的
unreliable|/ˌʌnrɪˈlaɪəbl/|adj.:不可靠的
unresolved|/ˌʌnrɪˈzɒlvd/|adj.:未解决的
unseen|/ˌʌnˈsiːn/|adj.:未见过的（测试集未见样本）
unstable|/ʌnˈsteɪbl/|adj.:不稳定的
unstructured|/ˌʌnˈstrʌktʃəd/|adj.:非结构化的
unsupervised|/ˌʌnˈsuːpəvaɪzd/|adj.:无监督的
update|/ˌʌpˈdeɪt/|v.:更新;n.:更新量
upgrade|/ˌʌpˈɡreɪd/|v.:升级;n.:升级
upper|/ˈʌpə(r)/|adj.:上界的（upper bound）；上部的
upstream|/ˌʌpˈstriːm/|adj.:上游的
usage|/ˈjuːsɪdʒ/|n.:用量；用法
use|/juːz/|v.:使用;n.:用途
useful|/ˈjuːsfl/|adj.:有用的；有效的
user|/ˈjuːzə(r)/|n.:用户
usual|/ˈjuːʒuəl/|adj.:通常的
utility|/juːˈtɪləti/|n.:效用；实用工具
utilization|/ˌjuːtəlaɪˈzeɪʃn/|n.:利用率
utilize|/ˈjuːtəlaɪz/|v.:利用；使用
valid|/ˈvælɪd/|adj.:有效的；合法的
validate|/ˈvælɪdeɪt/|v.:验证；校验
validation|/ˌvælɪˈdeɪʃn/|n.:验证（验证集/交叉验证）
validity|/vəˈlɪdəti/|n.:有效性；效度
valuable|/ˈvæljuəbl/|adj.:有价值的
value|/ˈvæljuː/|n.:值（Value）；数值；价值;v.:重视
vanish|/ˈvænɪʃ/|v.:消失；趋于零（梯度消失）
variable|/ˈveəriəbl/|n.:变量;adj.:可变的
variance|/ˈveəriəns/|n.:方差
variant|/ˈveəriənt/|n.:变体
variation|/ˌveəriˈeɪʃn/|n.:变分；变化；差异
variational|/ˌveəriˈeɪʃənl/|adj.:变分的（如变分推断 VAE）
variety|/vəˈraɪəti/|n.:多种多样；种类
various|/ˈveəriəs/|adj.:各种各样的；不同的
vary|/ˈveəri/|v.:变化；改变
vast|/vɑːst/|adj.:庞大的；大量的
vector|/ˈvektə(r)/|n.:向量；矢量
velocity|/vəˈlɒsəti/|n.:速度
verification|/ˌverɪfɪˈkeɪʃn/|n.:验证；核验
verify|/ˈverɪfaɪ/|v.:验证；核实
versatile|/ˈvɜːsətaɪl/|adj.:通用的；多功能的
version|/ˈvɜːʃn/|n.:版本
versus|/ˈvɜːsəs/|prep.:对比；与…相对
vertex|/ˈvɜːteks/|n.:顶点
vertical|/ˈvɜːtɪkl/|adj.:垂直的；纵向的
via|/ˈvaɪə/|prep.:通过；经由
viable|/ˈvaɪəbl/|adj.:可行的
vicinity|/vɪˈsɪnəti/|n.:邻域；附近
view|/vjuː/|n.:视图；视角；观点;v.:视作；查看
viewpoint|/ˈvjuːpɔɪnt/|n.:视角；观点
violate|/ˈvaɪəleɪt/|v.:违反（约束条件）
violation|/ˌvaɪəˈleɪʃn/|n.:违反；违背
virtual|/ˈvɜːtʃuəl/|adj.:虚拟的
virtually|/ˈvɜːtʃuəli/|adv.:几乎；实际上
visible|/ˈvɪzəbl/|adj.:可见的
vision|/ˈvɪʒn/|n.:视觉（计算机视觉）
visual|/ˈvɪʒuəl/|adj.:视觉的；可视化的
visualization|/ˌvɪʒuəlaɪˈzeɪʃn/|n.:可视化
visualize|/ˈvɪʒuəlaɪz/|v.:可视化
vital|/ˈvaɪtl/|adj.:至关重要的
vocabulary|/vəˈæbjələri/|n.:词表；词汇量
volume|/ˈvɒljuːm/|n.:体积；体数据；卷
volumetric|/ˌvɒljuˈmetrɪk/|adj.:体渲染的；三维体积的
voxel|/ˈvɒksl/|n.:体素（三维像素）
vulnerable|/ˈvʌlnərəbl/|adj.:脆弱的；易受攻击的
warn|/wɔːn/|v.:警告
warning|/ˈwɔːnɪŋ/|n.:警告
warrant|/ˈwɒrənt/|v.:使有必要；值得（进一步研究）
wave|/weɪv/|n.:波
wavefront|/ˈweɪvfrʌnt/|n.:波前
wavelength|/ˈweɪvleŋθ/|n.:波长
way|/weɪ/|n.:方式；方法
weak|/wiːk/|adj.:弱的（弱监督）
weakness|/ˈwiːknəs/|n.:弱点；不足
weight|/weɪt/|n.:权重；权值;v.:加权
weighted|/ˈweɪtɪd/|adj.:加权的
well-known|/ˌwel ˈnəʊn/|adj.:众所周知的；经典的
well-posed|/ˌwel ˈpəʊzd/|adj.:适定的
whereas|/ˌweərˈæz/|conj.:然而；鉴于（对比）
whereby|/weəˈbaɪ/|adv.:借此；凭此
whether|/ˈweðə(r)/|conj.:是否
whole|/həʊl/|adj.:整体的；全部的;n.:整体
wide|/waɪd/|adj.:宽的；广泛的
widely|/ˈwaɪdli/|adv.:广泛地
width|/wɪdθ/|n.:宽度
window|/ˈwɪndəʊ/|n.:窗口（滑动窗口/上下文窗口）
witness|/ˈwɪtnəs/|v.:见证；经历
word|/wɜːd/|n.:词；单词
work|/wɜːk/|n.:工作；研究著作;v.:有效；工作
worker|/ˈwɜːkə(r)/|n.:工作者；工作线程
workflow|/ˈwɜːkfləʊ/|n.:工作流；流程
workload|/ˈwɜːkləʊd/|n.:工作负载
worth|/wɜːθ/|adj.:值得的
wrap|/ræp/|v.:封装；包裹；换行
write|/raɪt/|v.:写入；撰写
writer|/ˈraɪtə(r)/|n.:作者；写入器
yield|/jiːld/|v.:产生；得出（结果）；屈服
zero-shot|/ˌzɪərəʊ ˈʃɒt/|adj.:零样本的
zone|/zəʊn/|n.:区域；带
zoom|/zuːm/|v.:缩放;n.:缩放
`;

const IRREGULAR_LEMMAS: Readonly<Record<string, string>> = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  began: 'begin', begun: 'begin', brought: 'bring', broke: 'break', broken: 'break',
  bought: 'buy', came: 'come', caught: 'catch', does: 'do', ate: 'eat', eaten: 'eat',
  feet: 'foot', felt: 'feel', forgot: 'forget', forgotten: 'forget',
  got: 'get', gotten: 'get', heard: 'hear', lay: 'lie', men: 'man', mice: 'mouse',
  nuclei: 'nucleus', sat: 'sit', slept: 'sleep', sold: 'sell', women: 'woman', won: 'win',
  appendices: 'appendix', bacteria: 'bacterium',
  analyses: 'analysis',
  axes: 'axis',
  bases: 'basis',
  flew: 'fly', flown: 'fly',
  built: 'build',
  children: 'child',
  chose: 'choose',
  chosen: 'choose',
  corpora: 'corpus',
  criteria: 'criterion',
  did: 'do',
  done: 'do',
  drawn: 'draw',
  drew: 'draw',
  driven: 'drive',
  drove: 'drive',
  extrema: 'extremum',
  fell: 'fall',
  fallen: 'fall',
  foci: 'focus',
  formulae: 'formula',
  found: 'find',
  gave: 'give',
  given: 'give',
  gone: 'go',
  grew: 'grow',
  grown: 'grow',
  had: 'have',
  has: 'have',
  held: 'hold',
  hypotheses: 'hypothesis',
  indices: 'index',
  kept: 'keep',
  knew: 'know',
  led: 'lead',
  left: 'leave',
  lemmata: 'lemma',
  loci: 'locus',
  learnt: 'learn',
  lost: 'lose',
  made: 'make',
  matrices: 'matrix',
  meant: 'mean',
  media: 'medium',
  met: 'meet',
  optima: 'optimum',
  paid: 'pay',
  phenomena: 'phenomenon',
  proven: 'prove',
  quanta: 'quantum',
  radii: 'radius',
  ran: 'run',
  read: 'read',
  rose: 'rise',
  risen: 'rise',
  said: 'say',
  saw: 'see',
  seen: 'see',
  sent: 'send',
  shown: 'show',
  showed: 'show',
  sought: 'seek',
  spectra: 'spectrum',
  spent: 'spend',
  split: 'split',
  spoke: 'speak',
  spoken: 'speak',
  stood: 'stand',
  struck: 'strike',
  taken: 'take',
  taught: 'teach',
  theses: 'thesis',
  thought: 'think',
  threw: 'throw',
  thrown: 'throw',
  told: 'tell',
  took: 'take',
  understood: 'understand',
  vertices: 'vertex',
  went: 'go',
  written: 'write',
  wrote: 'write',
};

const SPELLING_ALIASES: Readonly<Record<string, string>> = {
  amortise: 'amortize',
  amortised: 'amortized',
  unlabelled: 'unlabeled',
  realisation: 'realization',
  personalised: 'personalized',
  analyse: 'analyze',
  artefact: 'artifact',
  behaviour: 'behavior',
  cancelled: 'cancel',
  centre: 'center',
  characterise: 'characterize',
  colour: 'color',
  customise: 'customize',
  discretise: 'discretize',
  emphasise: 'emphasize',
  factorise: 'factorize',
  favour: 'favor',
  favourable: 'favorable',
  fibre: 'fiber',
  formalise: 'formalize',
  generalisation: 'generalization',
  generalise: 'generalize',
  grey: 'gray',
  initialisation: 'initialization',
  initialise: 'initialize',
  labelled: 'label',
  labelling: 'label',
  localise: 'localize',
  maximise: 'maximize',
  minimise: 'minimize',
  modelled: 'model',
  modelling: 'modeling',
  neighbour: 'neighbor',
  neighbourhood: 'neighborhood',
  normalisation: 'normalization',
  normalise: 'normalize',
  optimisation: 'optimization',
  optimise: 'optimize',
  optimiser: 'optimizer',
  organise: 'organize',
  parameterise: 'parameterize',
  polarisation: 'polarization',
  quantisation: 'quantization',
  quantise: 'quantize',
  realise: 'realize',
  recognise: 'recognize',
  regularisation: 'regularization',
  regularise: 'regularize',
  reparameterise: 'reparameterize',
  stabilise: 'stabilize',
  standardise: 'standardize',
  summarise: 'summarize',
  synchronise: 'synchronize',
  synthesise: 'synthesize',
  tokenise: 'tokenize',
  tokeniser: 'tokenizer',
  utilisation: 'utilization',
  utilise: 'utilize',
  visualisation: 'visualization',
  visualise: 'visualize',
};

const S2T_PAIRS =
  '与與专專業業东東丝絲丢丟两兩严嚴丧喪个個丰豐临臨为為举舉义義乐樂习習书書买買乱亂争爭于於亏虧云雲亚亞产產亲親亿億仅僅从從仓倉仪儀们們价價优優伙夥会會伟偉传傳伤傷伦倫伪偽体體余餘侧側侦偵偿償储儲儿兒兑兌兰蘭关關兴興养養内內冈岡册冊写寫军軍农農冲衝决決况況冻凍净淨准準凉涼减減凑湊几幾凤鳳凭憑凯凱击擊凿鑿划劃列列刘劉则則刚剛创創删刪别別制製剂劑剑劍剥剝剧劇劝勸办辦务務动動励勵劲勁劳勞势勢勋勳匮匱区區医醫华華协協单單卖賣占佔卢盧卤鹵卧臥卫衛却卻厂廠厅廳历歷厉厲压壓厌厭厕廁厘釐厢廂厦廈厨廚县縣参參双雙发發变變叙敘叠疊台臺叶葉号號叹嘆吁籲后後吓嚇吗嗎吨噸听聽启啟吴吳呕嘔员員呛嗆呜嗚周週咏詠响響哑啞哗嘩哟喲唤喚啸嘯喷噴嘱囑噜嚕尝嘗嚣囂团團园園围圍国國图圖圆圓执執场場块塊坏壞坚堅坛壇坝壩坞塢坟墳坠墜垄壟垒壘垦墾垫墊报報涂塗墙牆壮壯声聲处處备備复複够夠头頭夸誇夹夾夺奪奋奮奖獎奥奧妇婦妈媽妆妝妩嫵妪嫗姗姍娅婭娆嬈娇嬌娱娛娴嫻婵嬋婶嬸嫔嬪嬷嬤孙孫学學孪孿宁寧宝寶实實宠寵审審宪憲宫宮宽寬宾賓寝寢对對寻尋导導寿壽将將尔爾尘塵尴尷尸屍尽盡层層屉屜届屆属屬屡屢屿嶼岁歲岂豈岖嶇岗崗岛島岭嶺岿巋峡峽峥崢峦巒崭嶄带帶帧幀帮幫幂冪并並广廣庆慶库庫应應开開异異弃棄弯彎张張强強弹彈归歸当當录錄径徑彻徹忆憶忏懺忧憂怀懷态態怅悵怆愴怜憐总總恋戀恒恆耻恥恳懇恶惡恼惱悦悅悬懸悯憫惊驚惧懼惨慘惩懲惫憊惬愜惭慚惮憚惯慣愤憤愿願慑懾懒懶戏戲战戰户戶扑撲扩擴扫掃扬揚扰擾抚撫抛拋抠摳抡掄抢搶护護拟擬择擇敛斂数數整整断斷无無显顯权權构構标標样樣检檢残殘测測渐漸点點现現确確离離种種积積稳穩算算类類系係级級线線组組细細终終经經结結统統继繼维維综綜缓緩编編缩縮耦耦联聯范範获獲虚虛装裝计計认認训訓设設证證评評识識词詞译譯试試诗詩诚誠话話诞誕询詢该該详詳诫誡诬誣语語误誤诱誘说說诵誦请請诸諸诺諾读讀诽誹课課谁誰调調谅諒谈談谊誼谋謀谍諜谎謊谐諧谓謂谕諭谗讒谘諮谚諺谜謎谢謝谣謠谤謗谦謙谨謹谬謬谱譜谴譴贝貝贞貞负負贡貢财財责責贤賢败敗账賬货貨质質贩販贪貪贫貧贬貶购購贮貯贯貫贰貳贱賤贴貼贵貴贷貸贸貿费費贺賀贼賊贿賄赁賃赂賂赃贓资資赈賑赊賒赋賦赌賭赎贖赏賞赐賜赔賠赖賴赘贅赚賺赛賽赝贗赞贊赠贈赡贍赢贏趋趨跃躍迹跡踪蹤躯軀车車轨軌转轉轮輪软軟轰轟轴軸轻輕载載轿轎较較辄輒辅輔辆輛辈輩辉輝辐輻辑輯输輸辖轄辗輾辙轍辨辨辩辯辫辮边邊辽遼达達迁遷过過迈邁运運还還这這进進远遠违違连連迟遲迹跡适適选選逊遜递遞逻邏遗遺遥遙邻鄰郁鬱郑鄭邮郵乡鄉酱醬酿釀释釋里裡针針钉釘钙鈣钛鈦钝鈍钞鈔钟鐘钠鈉钡鋇钢鋼钥鑰钦欽钧鈞钨鎢钩鉤钮鈕钱錢钳鉗钻鑽钼鉬钾鉀铀鈾铁鐵铂鉑铃鈴铅鉛铆鉚铜銅铝鋁铠鎧铣銑铬鉻铭銘铰鉸铱銥铲鏟铵銨银銀铸鑄铺鋪链鏈销銷锁鎖锂鋰锄鋤锅鍋锆鋯锈鏽锉銼锋鋒锌鋅锐銳锑銻锗鍺错錯锚錨锡錫锢錮锣鑼锤錘锥錐锦錦锭錠键鍵锯鋸锰錳锻鍛镀鍍镁鎂镇鎮镉鎘镊鑷镌鐫镍鎳镐鎬镑鎊镜鏡镭鐳镯鐲镰鐮镶鑲长長门門闪閃闭閉问問闯闖闰閏闲閒间間闷悶闸閘闹鬧闺閨闻聞阀閥阁閣阂閡阅閱阈閾阉閹阐闡阔闊队隊阳陽阴陰阵陣阶階际際陆陸陇隴陈陳陕陝陨隕险險随隨隐隱隶隸难難雏雛雇僱静靜页頁顶頂顷頃项項顺順须須顽頑顾顧顿頓颁頒颂頌预預颅顱领領颇頗颈頸颊頰颐頤频頻颓頹颖穎颗顆题題颚顎颜顏额額颠顛颤顫风風飒颯飓颶飘飄飙飆飞飛馈饋饱飽饰飾饶饒馆館马馬驭馭驮馱驯馴驰馳驱驅驳駁驻駐驶駛驾駕验驗骤驟鲁魯鲜鮮鸟鳥鸣鳴鸿鴻黄黃点點齐齊齿齒龄齡龙龍龟龜';

let s2tMapCache: Map<string, string> | undefined;

function getSimplifiedToTraditionalMap(): Map<string, string> {
  if (s2tMapCache) return s2tMapCache;
  const map = new Map<string, string>();
  const chars = [...S2T_PAIRS,
    ...'访訪纳納汇匯虽雖许許观觀诉訴档檔论論术術担擔条條机機据據鉴鑑规規网網络絡碍礙础礎见見绑綁约約拦攔简簡浏瀏览覽绕繞画畫畴疇绘繪电電称稱码碼时時溃潰栏欄记記紧緊补補竞競杂雜损損盖蓋虑慮洁潔轭軛续續巩鞏掺摻献獻议議换換觉覺环環节節诊診胀脹纲綱讨討纠糾缠纏视視弥彌独獨馏餾炼煉缘緣师師庞龐蕴蘊练練匀勻业業极極倾傾爱愛滤濾灵靈涨漲满滿来來沟溝给給栅柵状狀穷窮诠詮绍紹签簽滞滯潜潛杆桿浅淺温溫众眾监監挂掛朴樸笔筆挡擋织織荡蕩纸紙暂暫罚罰渗滲摄攝辞辭纯純拥擁践踐缀綴绪緒荐薦绝絕韧韌订訂筛篩脚腳横橫栈棧撑撐纹紋热熱脉脈树樹触觸万萬纵縱摊攤气氣讯訊灾災挥揮讲講艺藝蓝藍胆膽桥橋携攜赶趕纪紀浓濃济濟绿綠氢氫盘盤脑腦让讓欢歡矿礦没沒脱脫旧舊职職红紅滚滾壳殼税稅胜勝',
    ...'系系制制周周里里干干表表',
  ];
  for (let index = 0; index + 1 < chars.length; index += 2) {
    map.set(chars[index]!, chars[index + 1]!);
  }
  s2tMapCache = map;
  return map;
}

let parsedLexiconCache: Map<string, ParsedLexiconEntry> | undefined;

function getLexicon(): Map<string, ParsedLexiconEntry> {
  if (parsedLexiconCache) return parsedLexiconCache;
  const map = new Map<string, ParsedLexiconEntry>();
  for (const rawLine of (RAW_LEXICON + READING_WORDS).split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const [rawWord, pronunciation = '', rawSenses = ''] = line.split('|');
    const headword = rawWord?.trim().toLowerCase();
    if (!headword || !rawSenses) continue;
    const senses: LexicalLookupSense[] = [];
    for (const chunk of rawSenses.split(';')) {
      const separator = chunk.indexOf(':');
      if (separator <= 0) continue;
      const partOfSpeech = chunk.slice(0, separator).trim();
      const meaning = chunk.slice(separator + 1).trim();
      if (meaning) {
        senses.push({
          meaning,
          ...(partOfSpeech ? { partOfSpeech } : {}),
        });
      }
    }
    if (senses.length && !map.has(headword)) {
      map.set(headword, { pronunciation: pronunciation.trim(), senses });
    }
  }
  parsedLexiconCache = map;
  return map;
}

export function toTraditionalGloss(text: string): string {
  const s2t = getSimplifiedToTraditionalMap();
  let converted = '';
  for (const char of text) {
    converted += s2t.get(char) ?? char;
  }
  return converted
    .replaceAll('複興', '復興')
    .replaceAll('複原', '復原')
    .replaceAll('複現', '復現')
    .replaceAll('恢複', '恢復')
    .replaceAll('回複', '回覆')
    .replaceAll('修複', '修復')
    .replace(/(複|繪|定)制/gu, '$1製')
    .replace(/制(?=[備造作圖])/gu, '製')
    .replace(/(關|聯)系/gu, '$1係')
    .replaceAll('詞匯', '詞彙')
    .replaceAll('主干', '主幹')
    .replaceAll('詞干', '詞幹')
    .replaceAll('干淨', '乾淨')
    .replace(/([這那哪])里/gu, '$1裡')
    .replaceAll('周末', '週末')
    .replaceAll('準許', '准許')
    .replaceAll('批準', '批准');
}

function normalizeCandidateWord(rawText: string): string | undefined {
  const trimmed = rawText
    .trim()
    .replace(/^['"“”‘’([{]+|['"“”‘’)\]}]+$/gu, '')
    .trim();
  if (!trimmed || trimmed.length < 2 || trimmed.length > 40) return undefined;
  if (!/^[A-Za-z]+(?:-[A-Za-z]+)*$/u.test(trimmed)) return undefined;
  return trimmed;
}

function lookupDirectOrAlias(
  lexicon: Map<string, ParsedLexiconEntry>,
  candidate: string,
): { lemma: string; entry: ParsedLexiconEntry } | undefined {
  const direct = lexicon.get(candidate);
  if (direct) return { lemma: candidate, entry: direct };
  const alias = SPELLING_ALIASES[candidate];
  if (alias) {
    const aliased = lexicon.get(alias);
    if (aliased) return { lemma: alias, entry: aliased };
  }
  const irregular = IRREGULAR_LEMMAS[candidate];
  if (irregular) {
    const mapped = lexicon.get(irregular);
    if (mapped) return { lemma: irregular, entry: mapped };
  }
  return undefined;
}

function inflectionCandidates(normalizedLower: string): string[] {
  const candidates: string[] = [];
  const push = (stem: string) => {
    if (stem.length >= 2 && !candidates.includes(stem)) candidates.push(stem);
  };

  if (normalizedLower.endsWith('ies') && normalizedLower.length > 4) {
    push(`${normalizedLower.slice(0, -3)}y`);
  }
  if (normalizedLower.endsWith('ves') && normalizedLower.length > 4) {
    push(`${normalizedLower.slice(0, -3)}f`);
    push(`${normalizedLower.slice(0, -3)}fe`);
  }
  if (normalizedLower.endsWith('es') && normalizedLower.length > 3) {
    push(normalizedLower.slice(0, -2));
    push(normalizedLower.slice(0, -1));
  }
  if (normalizedLower.endsWith('s') && !normalizedLower.endsWith('ss') && normalizedLower.length > 3) {
    push(normalizedLower.slice(0, -1));
  }
  if (normalizedLower.endsWith('ied') && normalizedLower.length > 4) {
    push(`${normalizedLower.slice(0, -3)}y`);
  }
  if (normalizedLower.endsWith('ed') && normalizedLower.length > 3) {
    const stem = normalizedLower.slice(0, -2);
    if (stem.endsWith('ick')) push(stem.slice(0,-1));
    push(stem);
    push(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) {
      push(stem.slice(0, -1));
    }
  }
  if (normalizedLower.endsWith('ing') && normalizedLower.length > 4) {
    const stem = normalizedLower.slice(0, -3);
    if (stem.endsWith('ick')) push(stem.slice(0,-1));
    push(stem);
    push(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) {
      push(stem.slice(0, -1));
    }
    if (stem.endsWith('y') && stem.length >= 2) {
      push(`${stem.slice(0, -1)}ie`);
    }
  }
  if (normalizedLower.endsWith('ier') && normalizedLower.length > 4) {
    push(`${normalizedLower.slice(0, -3)}y`);
  }
  if (normalizedLower.endsWith('iest') && normalizedLower.length > 5) {
    push(`${normalizedLower.slice(0, -4)}y`);
  }
  if (normalizedLower.endsWith('er') && normalizedLower.length > 4) {
    const stem = normalizedLower.slice(0, -2);
    push(stem);
    push(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) {
      push(stem.slice(0, -1));
    }
  }
  if (normalizedLower.endsWith('est') && normalizedLower.length > 5) {
    const stem = normalizedLower.slice(0, -3);
    push(stem);
    push(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) {
      push(stem.slice(0, -1));
    }
  }
  if (normalizedLower.endsWith('ily') && normalizedLower.length > 4) {
    push(`${normalizedLower.slice(0, -3)}y`);
  }
  if (normalizedLower.endsWith('ally') && normalizedLower.length > 5) {
    push(normalizedLower.slice(0, -2));
    push(normalizedLower.slice(0, -4));
  }
  if (normalizedLower.endsWith('ly') && normalizedLower.length > 4) {
    push(normalizedLower.slice(0, -2));
    push(`${normalizedLower.slice(0, -2)}e`);
    if (normalizedLower.endsWith('bly')) {
      push(`${normalizedLower.slice(0, -1)}e`);
    }
  }
  return candidates;
}

// Reverse stemming alone accepts arbitrary spellings such as "gooder",
// "taskes", "useing" or "readed". Verify the surface form before borrowing
// a headword. Exact spelling, including irregular and UK forms, still wins.
const GRADABLE = new Set((
  'able big bold brief bright broad cheap clean clear close coarse cold common costly dark deep dense early easy empty ' +
  'fast fine fit free full great greedy hard heavy high hot large late leaky light likely long loud low mild narrow near ' +
  'new nice noisy old plain poor quick quiet rare rich rough safe scarce sharp short simple slow small smooth soft solid ' +
  'sparse stable steady strict strong subtle tall thick thin tight tiny true warm weak wide young'
).split(' '));
const IRREGULAR_PAST = new Set((
  'arise be begin break bring build buy catch choose come cut do draw drive eat fall feel find fly forget get give go grow ' +
  'have hear hold keep know lead leave let lose make mean meet offset pay put read reset rise run say see seek sell send set sit sleep ' +
  'speak spend split stand strike take teach tell think throw understand win write'
).split(' '));
const DOUBLE_FINAL = new Set((
  'admit begin blur clip commit control crop debug defer drag drop embed emit equip excel fit forget format get hit incur ' +
  'infer input lag let log map occur offset omit output overfit overlap pad permit plan plot prefer put refer regret reset ' +
  'run scan set shop sit skip span split stem step stop strip submit sum swap tag transfer transmit trim win wrap'
).split(' '));

function validInflection(surface: string, stem: string): boolean {
  const y = /[^aeiou]y$/u.test(stem);
  if (surface.endsWith('s')) {
    if (/^(?:child|woman|man|mouse|person|foot|tooth|goose|ox|analysis|axis|basis|hypothesis|thesis|criterion|phenomenon)$/u.test(stem)) return false;
    if (/^(?:life|wife|knife|leaf|half|wolf|shelf|self)$/u.test(stem)) return surface === stem.replace(/fe?$/u,'ves');
    if (y) return surface === stem.slice(0,-1)+'ies';
    return surface === stem + (/(?:[sxz]|[cs]h|^echo|^go|^do)$/u.test(stem) ? 'es' : 's');
  }
  // An adverb can reverse the sense of the adjective (hard vs. hardly).
  // Keep the legacy candidates for display-only checks on old saved entries,
  // but only an explicit headword or spelling alias may supply its meaning.
  if (surface.endsWith('ly')) return false;
  if (/(?:er|est)$/u.test(surface)) {
    if (!GRADABLE.has(stem)) return false;
    const root = y ? stem.slice(0,-1)+'i' : /^(?:big|fit|hot|thin)$/u.test(stem) ? stem + stem.at(-1) : stem.replace(/e$/u,'');
    return surface === root + (surface.endsWith('er') ? 'er' : 'est');
  }
  const past = surface.endsWith('ed');
  if (past && IRREGULAR_PAST.has(stem)) return false;
  if (past && y) return surface === stem.slice(0,-1)+'ied';
  if (!past && stem.endsWith('ie')) return surface === stem.slice(0,-2)+'ying';
  const suffix = past ? 'ed' : 'ing';
  if (stem.endsWith('e') && (past || !/(?:ee|ye|oe)$/u.test(stem))) return surface === stem.slice(0,-1)+suffix;
  if (stem.endsWith('ic')) return surface === stem+'k'+suffix;
  if (DOUBLE_FINAL.has(stem)) return surface === stem+stem.at(-1)+suffix;
  return surface === stem+suffix ||
    (/^(?:cancel|label|model|travel|focus|signal|program|benefit)$/u.test(stem) &&
      surface === stem+stem.at(-1)+suffix);
}

export function resolveEnglishLemma(
  normalizedLower: string,
): { lemma: string; entry: ParsedLexiconEntry } | undefined {
  const lexicon = getLexicon();
  const immediate = lookupDirectOrAlias(lexicon, normalizedLower);
  if (immediate) return immediate;

  const candidates = inflectionCandidates(normalizedLower);
  // Only borrow senses that can form this inflection. In particular, an
  // unknown agent noun ending in -er is not a comparative of a verb.
  const allowed = /(?:er|est)$/u.test(normalizedLower)
    ? ['adj.']
    : /(?:ed|ing)$/u.test(normalizedLower)
      ? ['v.']
      : ['n.', 'v.'];
  for (const candidate of candidates) {
    // Don't form a second inflection from an already irregular stem (e.g. "wents").
    if (Object.hasOwn(IRREGULAR_LEMMAS, candidate) && !lexicon.has(candidate)) continue;
    if (!validInflection(normalizedLower, candidate)) continue;
    const hit = lookupDirectOrAlias(lexicon, candidate);
    if (!hit) continue;
    const senses = hit.entry.senses.filter((sense) => allowed.includes(sense.partOfSpeech ?? ''));
    if (senses.length) return { lemma: hit.lemma, entry: { ...hit.entry, senses } };
  }
  return undefined;
}

export function lookupOfflineWord(
  rawText: string,
  targetLanguage: string,
  sourceLanguage = 'auto',
): OfflineWordHit | undefined {
  if (
    targetLanguage !== 'zh-CN' &&
    targetLanguage !== 'zh-TW' &&
    targetLanguage !== 'zh'
  ) {
    return undefined;
  }
  if (sourceLanguage !== 'auto' && sourceLanguage !== 'en') {
    return undefined;
  }
  const cleanWord = normalizeCandidateWord(rawText);
  if (!cleanWord) return undefined;

  const lower = cleanWord.toLowerCase();
  // All-caps initialisms can coincide with frequent English function words.
  if (cleanWord === cleanWord.toUpperCase() && ambiguousCase(lower)) return;
  const resolved = resolveEnglishLemma(lower);
  if (!resolved) return undefined;

  const traditional = targetLanguage === 'zh-TW';
  const senses = resolved.entry.senses.map((sense) => ({
    meaning: traditional ? toTraditionalGloss(sense.meaning) : sense.meaning,
    ...(lower === resolved.lemma && sense.partOfSpeech ? { partOfSpeech: sense.partOfSpeech } : {}),
  }));
  const primarySense = senses[0]!;
  const primaryParts = primarySense.meaning.split('；').map((part) => part.trim()).filter(Boolean);
  const primaryMeaning = primaryParts.slice(0, 2).join('；') || primarySense.meaning;
  const distinctPartsOfSpeech = [
    ...new Set(senses.map((sense) => sense.partOfSpeech).filter(Boolean)),
  ];

  return {
    word: cleanWord,
    lemma: resolved.lemma,
    primaryMeaning,
    lexicalLookup: {
      ...(lower === resolved.lemma && resolved.entry.pronunciation
        ? { pronunciation: resolved.entry.pronunciation }
        : {}),
      ...(distinctPartsOfSpeech.length === 1 && distinctPartsOfSpeech[0]
        ? { partOfSpeech: distinctPartsOfSpeech[0] }
        : {}),
      senses,
    },
  };
}

/** Prior releases saved a stem's pronunciation as if it belonged to the selected
 * spelling. Recognise that precise combination only for display and suggestions.
 * Saved text and user edits remain authoritative, including in exports. */
export function savedLookupReference(entry: {
  word: string;
  meaning: string;
  targetLanguage?: string | undefined;
  partOfSpeech?: string | undefined;
  pronunciation?: string | undefined;
}): { lemma: string; exactMeaning?: string } | undefined {
  const word = normalizeCandidateWord(entry.word)?.toLowerCase();
  if (!word) return;
  const language = entry.targetLanguage ?? 'zh-CN';
  const current = lookupOfflineWord(word, language);
  if (current?.primaryMeaning === entry.meaning) {
    if (current.lemma !== word && (!entry.pronunciation ||
        entry.pronunciation === lookupOfflineWord(current.lemma, language)?.lexicalLookup.pronunciation)) {
      return {lemma: current.lemma};
    }
    return;
  }
  if (!entry.pronunciation) return;
  for (const candidate of inflectionCandidates(word)) {
    const old = lookupOfflineWord(candidate, language);
    if (old?.lemma === candidate && old.primaryMeaning === entry.meaning &&
        old.lexicalLookup.pronunciation === entry.pronunciation &&
        old.lexicalLookup.partOfSpeech === entry.partOfSpeech) {
      return {lemma: candidate, ...(current?.lemma === word ? {exactMeaning:current.primaryMeaning} : {})};
    }
  }
}

export function formatOfflineWordPreview(hit: OfflineWordHit): string {
  const parts: string[] = [];
  if (hit.lexicalLookup.pronunciation) {
    parts.push(hit.lexicalLookup.pronunciation);
  }
  const glosses = hit.lexicalLookup.senses
    .slice(0, 2)
    .map((sense) => `${sense.partOfSpeech ? `${sense.partOfSpeech} ` : ''}${sense.meaning}`);
  if (glosses.length) {
    parts.push(glosses.join('  '));
  }
  return parts.join('  ');
}

function lexicalPart(value: string | undefined): string {
  const tag = value?.toLowerCase().trim().replace(/\.$/u, '') ?? '';
  switch (tag) {
    case 'noun': case '名词': case '名詞': return 'n';
    case 'verb': case 'vi': case 'vt': case '动词': case '動詞': return 'v';
    case 'adjective': case '形容词': case '形容詞': return 'adj';
    case 'adverb': case '副词': case '副詞': return 'adv';
    default: return tag;
  }
}

export function mergeOfflineLexicalLookup(
  providerLookup: LexicalLookup | undefined,
  offlineLookup: LexicalLookup,
): LexicalLookup {
  if (!providerLookup) {
    return {
      ...(offlineLookup.pronunciation ? { pronunciation: offlineLookup.pronunciation } : {}),
      ...(offlineLookup.partOfSpeech ? { partOfSpeech: offlineLookup.partOfSpeech } : {}),
      senses: offlineLookup.senses.slice(0, 3),
    };
  }
  const contextPart = lexicalPart(providerLookup.partOfSpeech || providerLookup.senses[0]?.partOfSpeech);
  const senses = contextPart
    ? offlineLookup.senses.filter((sense) => lexicalPart(sense.partOfSpeech || offlineLookup.partOfSpeech) === contextPart)
    : offlineLookup.senses;
  if (!senses.length) return providerLookup;
  const pronunciation = providerLookup.pronunciation || offlineLookup.pronunciation;
  const partOfSpeech = providerLookup.partOfSpeech || offlineLookup.partOfSpeech;
  const combinedSenses: LexicalLookupSense[] = [...providerLookup.senses];
  for (const offlineSense of senses) {
    if (combinedSenses.length >= 3) break;
    const normalizedOffline = offlineSense.meaning.trim().toLowerCase();
    const duplicate = combinedSenses.some(
      (existing) => existing.meaning.trim().toLowerCase() === normalizedOffline,
    );
    if (!duplicate) {
      combinedSenses.push(offlineSense);
    }
  }
  return {
    ...(pronunciation ? { pronunciation } : {}),
    ...(partOfSpeech ? { partOfSpeech } : {}),
    senses: combinedSenses.slice(0, 3),
  };
}
