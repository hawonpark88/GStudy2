/* 영어 문제. 한 줄이 한 문제이며, 줄을 더하면 문제가 늘어납니다. */
(() => {
  const lines = text => text.trim().split("\n").map(line => line.split("|").map(part => part.trim()));
  // 단어 | 뜻
  const words = {
    mid: lines(`borrow|빌리다
return|돌려주다
choose|고르다
decide|결정하다
explain|설명하다
improve|향상시키다
protect|보호하다
follow|따라가다
arrive|도착하다
forget|잊다
remember|기억하다
believe|믿다
collect|모으다
share|나누다, 공유하다
invent|발명하다
discover|발견하다
celebrate|축하하다
prepare|준비하다
waste|낭비하다
save|절약하다, 구하다
weather|날씨
culture|문화
experience|경험
opinion|의견
advice|조언
neighbor|이웃
favor|부탁, 호의
health|건강
environment|환경
history|역사
dangerous|위험한
careful|조심하는
popular|인기 있는
different|다른
important|중요한
difficult|어려운
nervous|긴장한
honest|정직한
curious|호기심 많은
lonely|외로운
suddenly|갑자기
together|함께
usually|보통, 대개
almost|거의
enough|충분한
quiet|조용한
empty|비어 있는
healthy|건강한
foreign|외국의
ancient|고대의
add|더하다
allow|허락하다
appear|나타나다
argue|말다툼하다
attend|참석하다
avoid|피하다
belong|속하다
build|짓다
climb|오르다
compare|비교하다
complain|불평하다
connect|연결하다
cough|기침하다
create|만들어 내다
deliver|배달하다
describe|묘사하다
donate|기부하다
encourage|격려하다
escape|탈출하다
expect|기대하다
fail|실패하다
fold|접다
guess|추측하다
hide|숨기다
hurt|다치게 하다
introduce|소개하다
invite|초대하다
lend|빌려주다
measure|재다, 측정하다
notice|알아차리다
offer|제공하다
order|주문하다
plant|심다
practice|연습하다
produce|생산하다
promise|약속하다
recycle|재활용하다
repeat|반복하다
respect|존경하다
solve|해결하다
spread|퍼지다
succeed|성공하다
suggest|제안하다, 권하다
support|지지하다
throw|던지다
translate|번역하다
trust|신뢰하다
wonder|궁금해하다
audience|관객
blanket|담요
century|세기, 100년
customer|손님
disease|질병
earthquake|지진
effort|노력
festival|축제
goal|목표
island|섬
language|언어
medicine|약
pollution|오염
script|대본
secret|비밀
seed|씨앗
temperature|온도`),
    high: lines(`abandon|버리다, 포기하다
acquire|얻다, 습득하다
adapt|적응하다
anticipate|예상하다
assume|가정하다
attribute|~의 탓으로 돌리다
compensate|보상하다
conduct|수행하다
contribute|기여하다
convince|설득하다, 납득시키다
derive|유래하다, 끌어내다
diminish|줄어들다
emerge|나타나다, 떠오르다
emphasize|강조하다
enhance|향상시키다, 높이다
exclude|제외하다
imply|암시하다
interpret|해석하다
maintain|유지하다
neglect|소홀히 하다
perceive|인식하다
persist|지속하다
prohibit|금지하다
reveal|드러내다
sustain|지탱하다, 지속시키다
undergo|겪다
abundant|풍부한
ambiguous|모호한
adequate|충분한, 적절한
arbitrary|임의적인
coherent|일관성 있는
crucial|매우 중요한
deliberate|의도적인
diverse|다양한
explicit|명시적인
inevitable|피할 수 없는
inherent|내재하는
reluctant|꺼리는
subtle|미묘한
vulnerable|취약한
consequence|결과
criterion|기준
evidence|증거
hypothesis|가설
incentive|장려책, 동기
obstacle|장애물
perspective|관점
phenomenon|현상
priority|우선순위
tendency|경향
accelerate|가속하다
accomplish|성취하다
accumulate|축적하다
advocate|옹호하다
allocate|할당하다
adjust|조정하다
appreciate|진가를 알아보다
assert|단언하다
coincide|동시에 일어나다
collaborate|협력하다
compel|강요하다
comprehend|이해하다
confine|제한하다, 가두다
conserve|보존하다
constitute|구성하다
contradict|모순되다
deceive|속이다
demonstrate|입증하다
deprive|박탈하다
detect|감지하다
devote|바치다, 헌신하다
discard|버리다, 폐기하다
disrupt|방해하다, 중단시키다
distinguish|구별하다
dominate|지배하다
embrace|받아들이다, 포용하다
endure|견디다
evaluate|평가하다, 값을 매기다
exaggerate|과장하다
exploit|착취하다, 이용하다
facilitate|용이하게 하다
fluctuate|변동하다
hinder|저해하다
illustrate|설명하다, 예증하다
impose|부과하다
induce|유도하다
inherit|상속받다
integrate|통합하다
justify|정당화하다
manipulate|조종하다
modify|수정하다
obscure|흐리게 하다, 모호하게 하다
predict|예측하다
reinforce|강화하다
resist|저항하다
restore|복원하다
speculate|추측하다, 사색하다
stimulate|자극하다
suppress|억누르다
transform|변형시키다
yield|산출하다, 양보하다
authentic|진짜의
competent|유능한
conventional|관습적인
fragile|깨지기 쉬운
gradual|점진적인
innate|타고난
obsolete|구식의, 쓸모없는
profound|심오한
rational|합리적인
rigid|엄격한, 뻣뻣한
simultaneous|동시의
spontaneous|자발적인
superficial|피상적인
tedious|지루한`)
  };
  // 문장 | 정답 | 오답 | 오답 | 오답 | 해석
  const blanks = {
    mid: lines(`Can I ____ your pencil? I left mine at home.|borrow|lend|sell|throw|네 연필 좀 빌릴 수 있을까? 내 것을 집에 두고 왔어.
She has lived in Busan ____ 2020.|since|for|during|by|그녀는 2020년부터 부산에 살고 있다.
He was so tired ____ he fell asleep at once.|that|what|than|which|그는 너무 피곤해서 바로 잠들었다.
My brother is ____ than me.|taller|tall|tallest|the tallest|내 남동생은 나보다 키가 크다.
There are ____ students in the gym, so it is noisy.|many|much|little|a little|체육관에 학생이 많아서 시끄럽다.
I enjoy ____ books before bed.|reading|read|reads|to read|나는 자기 전에 책 읽는 것을 즐긴다.
We decided ____ a movie on Sunday.|to watch|watching|watch|watched|우리는 일요일에 영화를 보기로 했다.
This letter was ____ by my grandmother.|written|write|wrote|writing|이 편지는 할머니가 쓰셨다.
If it ____ tomorrow, we will stay home.|rains|rained|will rain|raining|내일 비가 오면 우리는 집에 있을 것이다.
I have never ____ to Jeju Island.|been|be|was|being|나는 제주도에 가 본 적이 없다.
The girl ____ is singing on the stage is my sister.|who|which|whose|whom|무대에서 노래하고 있는 소녀는 내 여동생이다.
Turn off the light when you ____ the room.|leave|enter|arrive|stay|방을 나갈 때 불을 꺼라.
My mom told me ____ my room.|to clean|cleaning|cleaned|cleans|엄마가 내게 방을 청소하라고 말씀하셨다.
He speaks English very ____.|well|good|nice|better|그는 영어를 아주 잘한다.
You must wear a helmet to ____ your head.|protect|forget|break|share|머리를 보호하기 위해 헬멧을 써야 한다.
We were late, ____ we missed the bus.|so|but|or|because|우리는 늦어서 버스를 놓쳤다.
She stayed home ____ she had a cold.|because|so|but|or|그녀는 감기에 걸려서 집에 있었다.
How ____ do you brush your teeth? — Three times a day.|often|long|far|old|너는 이를 얼마나 자주 닦니? — 하루에 세 번.
I am looking ____ to meeting you.|forward|after|for|up|나는 너를 만나기를 고대하고 있어.
Water turns into ice when it ____.|freezes|boils|burns|melts|물은 얼면 얼음이 된다.
Let me ____ you some advice about the test.|give|take|make|do|시험에 대해 조언을 좀 해 줄게.
The museum is closed ____ Mondays.|on|in|at|to|그 박물관은 월요일마다 문을 닫는다.
This is the ____ interesting story I have ever read.|most|more|much|best|이것은 내가 읽은 것 중 가장 재미있는 이야기다.
Don't ____ water. We need to save it.|waste|drink|need|carry|물을 낭비하지 마. 우리는 물을 아껴야 해.
He asked me where I ____.|lived|do live|living|to live|그는 내가 어디에 사는지 물었다.
I have to finish my homework ____ dinner.|before|because|if|so|나는 저녁 식사 전에 숙제를 끝내야 한다.
There ____ a lot of snow last winter.|was|were|is|are|지난겨울에는 눈이 많이 왔다.
She ____ to school by bus every day.|goes|go|going|gone|그녀는 매일 버스로 학교에 간다.
What were you ____ at nine last night?|doing|do|did|done|어젯밤 9시에 무엇을 하고 있었니?
Tom ____ his leg while he was playing soccer.|broke|break|broken|breaking|톰은 축구를 하다가 다리가 부러졌다.
Jisu is good ____ drawing animals.|at|in|for|with|지수는 동물을 잘 그린다.
We are going to ____ a surprise party for him.|have|has|having|had|우리는 그를 위해 깜짝파티를 할 것이다.
You ____ better see a doctor.|had|have|has|having|너는 병원에 가 보는 게 좋겠다.
My father stopped ____ last year for his health.|smoking|to smoke|smoke|smoked|아버지는 건강을 위해 작년에 담배를 끊으셨다.
This box is ____ heavy for me to carry.|too|so|very|enough|이 상자는 내가 들기에는 너무 무겁다.
He is old ____ to ride a bike alone.|enough|too|so|such|그는 혼자 자전거를 탈 만큼 나이가 들었다.
The movie made me ____.|cry|to cry|crying|cried|그 영화는 나를 울게 만들었다.
I saw her ____ the street.|crossing|to cross|crosses|crossed by|나는 그녀가 길을 건너는 것을 보았다.
The window was ____ by the ball.|broken|broke|break|breaking|창문이 공에 맞아 깨졌다.
Do you know how ____ this machine?|to use|using|use|used|이 기계를 어떻게 쓰는지 아니?
Mina is the girl ____ hair is very long.|whose|who|which|that|미나는 머리가 아주 긴 소녀다.
The book ____ I bought yesterday is interesting.|which|who|whose|what|내가 어제 산 책은 재미있다.
I don't know ____ he will come or not.|whether|that|what|which|그가 올지 안 올지 모르겠다.
It is important ____ enough water.|to drink|drink|drank|drinks|물을 충분히 마시는 것은 중요하다.
It was kind ____ you to help me.|of|for|to|with|나를 도와주다니 너는 친절하구나.
It is dangerous ____ children to swim here.|for|of|to|with|아이들이 여기서 수영하는 것은 위험하다.
Seoul is as ____ as Tokyo.|crowded|more crowded|most crowded|crowding|서울은 도쿄만큼 붐빈다.
Yuna runs the ____ in my class.|fastest|faster|fast|more fast|유나는 우리 반에서 가장 빨리 달린다.
Health is ____ important than money.|more|most|much|very|건강은 돈보다 더 중요하다.
How ____ is it from here to the station?|far|long|often|many|여기서 역까지 얼마나 머니?
How ____ did you stay in London?|long|far|tall|much|런던에 얼마나 오래 머물렀니?
____ a beautiful garden it is!|What|How|Which|Who|정말 아름다운 정원이구나!
____ fast he runs!|How|What|Which|Why|그는 정말 빨리 달리는구나!
You like spicy food, ____ you?|don't|do|aren't|didn't|너는 매운 음식을 좋아하지, 그렇지 않니?
She can't drive, ____ she?|can|can't|does|is|그녀는 운전을 못 하지, 그렇지?
I'm interested ____ Korean history.|in|on|at|to|나는 한국사에 관심이 있다.
The mountain is covered ____ snow.|with|by|of|in|그 산은 눈으로 덮여 있다.
Don't be afraid ____ making mistakes.|of|to|at|with|실수하는 것을 두려워하지 마.
Please turn ____ the music. It's too loud.|down|up|on|in|음악 소리를 줄여 줘. 너무 시끄러워.
He put ____ his coat and went out.|on|off|up|away|그는 외투를 입고 밖으로 나갔다.
I get ____ at seven every morning.|up|on|off|in|나는 매일 아침 7시에 일어난다.
My grandmother takes care ____ the garden.|of|for|with|to|할머니가 정원을 돌보신다.
They gave ____ climbing because of the storm.|up|in|off|on|그들은 폭풍 때문에 등반을 포기했다.
I look like my mom, but my sister takes ____ my dad.|after|off|out|on|나는 엄마를 닮았지만 여동생은 아빠를 닮았다.
We ran ____ of milk, so I went to the store.|out|off|away|in|우유가 다 떨어져서 가게에 갔다.
He ____ already finished his lunch.|has|have|is|had been|그는 벌써 점심을 다 먹었다.
Have you ____ eaten Indian food?|ever|never|yet|ago|인도 음식을 먹어 본 적이 있니?
I met him three years ____.|ago|before|since|for|나는 3년 전에 그를 만났다.
She has studied English ____ five years.|for|since|during|in|그녀는 5년 동안 영어를 공부해 왔다.
Neither Tom ____ Jane likes carrots.|nor|or|and|but|톰도 제인도 당근을 좋아하지 않는다.
Both Mike ____ Susan are from Canada.|and|or|nor|but|마이크와 수전은 둘 다 캐나다 출신이다.
Not only I ____ also my brother likes chess.|but|and|or|so|나뿐만 아니라 내 남동생도 체스를 좋아한다.
Hurry up, ____ you will miss the train.|or|and|so|but|서둘러, 그렇지 않으면 기차를 놓칠 거야.
Study hard, ____ you will pass the exam.|and|or|but|nor|열심히 공부해, 그러면 시험에 합격할 거야.
____ it was raining, we played outside.|Although|Because|If|So|비가 오고 있었지만 우리는 밖에서 놀았다.
I will call you ____ I arrive.|when|that|what|which|도착하면 너에게 전화할게.
Unless you ____ now, you will be late.|leave|left|will leave|leaving|지금 떠나지 않으면 늦을 거야.
If I ____ a bird, I could fly to you.|were|am|be|been|내가 새라면 너에게 날아갈 수 있을 텐데.
I wish I ____ taller.|were|am|be|will be|내 키가 더 크면 좋을 텐데.
The boy ____ next to Jane is my cousin.|sitting|sits|sat|to sitting|제인 옆에 앉아 있는 소년은 내 사촌이다.
This is a picture ____ by Van Gogh.|painted|painting|paints|to paint|이것은 반 고흐가 그린 그림이다.
I'm so ____ that we won the game.|excited|exciting|excite|excites|우리가 경기에서 이겨서 정말 신난다.
The news was very ____.|surprising|surprised|surprise|surprises|그 소식은 매우 놀라웠다.
He asked me ____ open the window.|to|for|that|of|그는 나에게 창문을 열어 달라고 부탁했다.
I want something cold ____.|to drink|drinking|drink|drank|나는 시원한 마실 것을 원한다.
She went to the library ____ books.|to borrow|borrow|borrowed|borrows|그녀는 책을 빌리러 도서관에 갔다.
He used to ____ in the country.|live|living|lived|lives|그는 시골에 살곤 했다.
I'm used to ____ up early.|getting|get|got|gets|나는 일찍 일어나는 것에 익숙하다.
You don't have ____ bring your lunch.|to|for|that|of|점심을 가져올 필요는 없다.
You must not ____ in the library.|run|to run|running|ran|도서관에서 뛰면 안 된다.
Each student ____ a locker.|has|have|having|are having|각 학생은 사물함을 하나씩 가지고 있다.
One of my friends ____ in Japan.|lives|live|living|are living|내 친구 중 한 명은 일본에 산다.
I have two dogs. One is white and ____ is black.|the other|other|another|others|나는 개가 두 마리 있다. 하나는 흰색이고 다른 하나는 검은색이다.
She cut ____ while she was cooking.|herself|her|she|hers|그녀는 요리하다가 베였다.
Can you tell me where the bank ____?|is|be|are|does|은행이 어디 있는지 말해 줄 수 있니?
Do you want to go hiking? — ____ good.|Sounds|Hears|Listens|Looks at|등산 갈래? — 좋아.
There is ____ milk in the glass. We need more.|little|few|many|a few|잔에 우유가 거의 없다. 더 필요하다.
Would you mind ____ the door?|closing|to close|close|closed|문을 닫아 주시겠어요?
My brother is ____ in the soccer club at school.|involved|involving|involve|involves|내 형은 학교 축구 동아리에 참여하고 있다.
Let's meet in front ____ the theater.|of|to|at|from|극장 앞에서 만나자.`),
    high: lines(`The new policy is expected to ____ the quality of public education.|enhance|diminish|exclude|abandon|그 새 정책은 공교육의 질을 높일 것으로 기대된다.
Not until he lost his health ____ how precious it was.|did he realize|he realized|he did realize|realized he|그는 건강을 잃고 나서야 그것이 얼마나 소중한지 깨달았다.
Had I known the truth, I ____ differently.|would have acted|will act|acted|would act|내가 진실을 알았더라면 다르게 행동했을 것이다.
The evidence was so ____ that experts interpreted it in different ways.|ambiguous|explicit|obvious|precise|그 증거는 너무 모호해서 전문가들이 서로 다르게 해석했다.
____ by the results, the researchers repeated the experiment.|Surprised|Surprising|To surprise|Surprise|결과에 놀란 연구자들은 실험을 반복했다.
What matters most is not the result ____ the process.|but|and|or|so|가장 중요한 것은 결과가 아니라 과정이다.
The doctor suggested that he ____ more exercise.|get|gets|got|getting|의사는 그가 운동을 더 해야 한다고 제안했다.
Many species failed to ____ to the rapidly changing climate.|adapt|adopt|adjusting|admit|많은 종이 빠르게 변하는 기후에 적응하지 못했다.
This is the village ____ my grandparents grew up.|where|which|what|who|이곳은 나의 조부모님이 자라신 마을이다.
He was accused of ____ the safety rules.|neglecting|neglect|neglected|to neglect|그는 안전 규칙을 소홀히 했다는 비난을 받았다.
The number of visitors ____ increased since last year.|has|have|are|having|방문객 수가 작년 이후로 증가했다.
____ the heavy rain, the game continued.|Despite|Although|Because|However|폭우에도 불구하고 경기는 계속되었다.
Children are especially ____ to online misinformation.|vulnerable|inevitable|abundant|deliberate|아이들은 온라인상의 잘못된 정보에 특히 취약하다.
The book, ____ was published last year, became a bestseller.|which|that|what|who|작년에 출판된 그 책은 베스트셀러가 되었다.
She was ____ to share her opinion because she was afraid of criticism.|reluctant|eager|willing|delighted|그녀는 비판이 두려워 의견을 말하기를 꺼렸다.
It is no use ____ over spilt milk.|crying|to cry|cry|cried|엎질러진 우유를 두고 울어 봐야 소용없다.
The more you practice, the ____ you become.|more confident|most confident|confident|confidently|연습을 많이 할수록 더 자신감이 생긴다.
Regular sleep is ____ for memory and concentration.|crucial|arbitrary|harmful|irrelevant|규칙적인 수면은 기억력과 집중력에 매우 중요하다.
The law ____ smoking in public buildings.|prohibits|encourages|permits|promotes|그 법은 공공건물에서의 흡연을 금지한다.
He spoke as if he ____ everything about the case.|knew|knows|has known|will know|그는 그 사건에 대해 모든 것을 아는 것처럼 말했다.
Scientists tested the ____ through a series of experiments.|hypothesis|obstacle|priority|incentive|과학자들은 일련의 실험을 통해 그 가설을 검증했다.
She must ____ the email, because she knows about the change.|have read|read|reading|had read|그녀는 그 변경을 알고 있으니 이메일을 읽었음이 틀림없다.
Technology has made it easier ____ with people abroad.|to communicate|communicate|communicated|communicates|기술은 해외에 있는 사람들과 소통하는 것을 더 쉽게 만들었다.
His success can be ____ to years of hard work.|attributed|contributed|distributed|excluded|그의 성공은 수년간의 노력 덕분이라고 할 수 있다.
We should look at the problem from a different ____.|perspective|phenomenon|consequence|criterion|우리는 그 문제를 다른 관점에서 봐야 한다.
The committee has yet to ____ a final decision.|reach|arrive|do|take off|위원회는 아직 최종 결정에 이르지 못했다.
Only after the storm passed ____ to leave the shelter.|were we able|we were able|we able were|able we were|폭풍이 지나간 뒤에야 우리는 대피소를 떠날 수 있었다.
Were it not for water, no living thing ____ survive.|could|can|will|must|물이 없다면 어떤 생물도 살아남을 수 없을 것이다.
The bridge, ____ in 1890, is still in use.|built|building|was built|to build|1890년에 지어진 그 다리는 아직도 쓰이고 있다.
He regretted ____ harder when he was young.|not studying|not to study|not study|didn't study|그는 젊었을 때 더 열심히 공부하지 않은 것을 후회했다.
Please remember ____ the door when you leave.|to lock|locking|locked|lock|나갈 때 문을 잠그는 것을 기억하세요.
I remember ____ her somewhere before.|meeting|to meet|meet|met|나는 예전에 어디선가 그녀를 만난 기억이 있다.
The researchers found it difficult ____ the results.|to explain|explaining to|explained|explain|연구자들은 결과를 설명하기 어렵다는 것을 알았다.
She is one of the few people who ____ the secret.|know|knows|knowing|is knowing|그녀는 그 비밀을 아는 몇 안 되는 사람 중 한 명이다.
Not a single word ____ during the ceremony.|was spoken|spoke|was speaking|has spoken|의식 동안 단 한 마디도 오가지 않았다.
The reason ____ he left remains unknown.|why|which|what|how|그가 떠난 이유는 여전히 알려지지 않았다.
There was a time ____ letters were the only means of contact.|when|where|which|whose|편지가 유일한 연락 수단이던 때가 있었다.
____ surprised me most was his calm attitude.|What|That|Which|Who|나를 가장 놀라게 한 것은 그의 침착한 태도였다.
The fact ____ he apologized does not change the result.|that|which|what|whose|그가 사과했다는 사실이 결과를 바꾸지는 않는다.
She has three sons, all of ____ are doctors.|whom|who|them|which|그녀에게는 아들이 셋 있는데, 모두 의사다.
The city in ____ he was born has changed a lot.|which|that|where|what|그가 태어난 도시는 많이 변했다.
However ____ you try, you cannot please everyone.|hard|hardly|harder|hardest|아무리 열심히 노력해도 모두를 만족시킬 수는 없다.
No matter ____ happens, stay calm.|what|that|which of|whose|무슨 일이 일어나더라도 침착해라.
He could ____ believe his eyes.|hardly|hard|hardness|harden|그는 자기 눈을 거의 믿을 수 없었다.
The students were made ____ the hall.|to clean|clean|cleaning|cleaned|학생들은 강당을 청소하게 되었다.
I had my computer ____ yesterday.|repaired|repair|repairing|to repair|나는 어제 컴퓨터를 수리받았다.
With his eyes ____, he listened to the music.|closed|closing|close|to close|그는 눈을 감은 채 음악을 들었다.
____ from space, the Earth looks like a blue ball.|Seen|Seeing|See|To seeing|우주에서 보면 지구는 파란 공처럼 보인다.
Having ____ the work, she went home.|finished|finish|finishing|to finish|일을 끝낸 뒤 그녀는 집으로 갔다.
It being Sunday, the shops ____ closed.|were|was|being|be|일요일이라서 가게들이 닫혀 있었다.
The population of the city is larger than ____ of Busan.|that|those|it|one|그 도시의 인구는 부산의 인구보다 많다.
The ears of a rabbit are longer than ____ of a cat.|those|that|it|them|토끼의 귀는 고양이의 귀보다 길다.
A number of tourists ____ the palace every day.|visit|visits|visiting|is visiting|많은 관광객이 매일 그 궁을 방문한다.
Two thirds of the land ____ covered with forest.|is|are|have|being|그 땅의 3분의 2는 숲으로 덮여 있다.
He speaks as if nothing ____ yesterday.|had happened|happens|happen|will happen|그는 어제 아무 일도 없었던 것처럼 말한다.
It is time that you ____ to bed.|went|go|going|gone|네가 잠자리에 들 시간이다.
If you had left earlier, you ____ late now.|would not be|will not be|are not|have not been|더 일찍 떠났더라면 지금 늦지 않았을 텐데.
The manager insisted that the report ____ by Friday.|be submitted|submits|is submitting|submitted by|관리자는 보고서가 금요일까지 제출되어야 한다고 주장했다.
She avoided ____ his question directly.|answering|to answer|answer|answered|그녀는 그의 질문에 직접 답하는 것을 피했다.
He failed ____ his promise.|to keep|keeping|keep|kept|그는 약속을 지키지 못했다.
This method is worth ____.|trying|to try|try|tried|이 방법은 시도해 볼 가치가 있다.
They are committed to ____ the environment.|protecting|protect|protected|be protecting|그들은 환경을 보호하는 데 전념하고 있다.
I look forward to ____ from you soon.|hearing|hear|heard|be heard|곧 당신의 소식을 듣기를 고대합니다.
She objected to ____ treated like a child.|being|be|been|is|그녀는 아이처럼 취급받는 것에 반대했다.
The plan sounds ____ on paper, but it may fail.|perfect|perfectly|perfection|perfected by|그 계획은 이론상 완벽하게 들리지만 실패할 수도 있다.
The soup tastes ____.|strange|strangely|strangeness|stranger than|그 수프는 맛이 이상하다.
He is ____ to make the same mistake again.|unlikely|impossible|unable of|likely not|그는 같은 실수를 다시 할 것 같지 않다.
Scientists ____ data from hundreds of volunteers.|collected|corrected|connected|convicted|과학자들은 수백 명의 자원자에게서 자료를 모았다.
Good listeners pay ____ to what others say.|attention|tension|intention|extension|잘 듣는 사람은 다른 사람의 말에 주의를 기울인다.
The new drug had no serious side ____.|effects|affects|efforts|affairs|그 신약에는 심각한 부작용이 없었다.
Noise can ____ your ability to concentrate.|affect|effect|afford|infect|소음은 집중력에 영향을 줄 수 있다.
Patience is a ____ for learning any skill.|prerequisite|consequence|coincidence|substitute|인내는 어떤 기술을 배우는 데든 필요한 전제 조건이다.
The two theories are not ____; both can be true.|contradictory|identical|related|scientific|두 이론은 모순되지 않는다. 둘 다 참일 수 있다.
The company decided to ____ its outdated system.|replace|remain|resemble|remind|그 회사는 낡은 시스템을 교체하기로 결정했다.
Heavy traffic is a major ____ to economic growth.|obstacle|benefit|solution|incentive|극심한 교통 체증은 경제 성장의 주요 장애물이다.
We tend to ____ information that supports our beliefs.|favor|reject|doubt|ignore|우리는 자신의 믿음을 뒷받침하는 정보를 선호하는 경향이 있다.
Her argument was so ____ that everyone agreed.|convincing|confusing|weak|irrelevant|그녀의 주장은 매우 설득력이 있어서 모두가 동의했다.
The desert climate is ____ for growing rice.|unsuitable|ideal|perfect|adequate|사막 기후는 벼를 재배하기에 적합하지 않다.
Exercise can ____ the risk of heart disease.|reduce|increase|ignore|cause|운동은 심장병의 위험을 줄일 수 있다.
Languages constantly ____ as society changes.|evolve|vanish at once|freeze|stay|언어는 사회가 변함에 따라 끊임없이 진화한다.
The museum offers free ____ on the last Friday of the month.|admission|permission|omission|commission|그 박물관은 매달 마지막 금요일에 무료 입장을 제공한다.
A balanced diet is ____ to good health.|essential|harmful|opposed|indifferent|균형 잡힌 식단은 건강에 필수적이다.
She resigned ____ of poor health.|because|although|despite|instead|그녀는 건강이 나빠서 사임했다.
____, the experiment did not go as planned.|Unfortunately|Fortunate|Fortune|Unfortunate|유감스럽게도 실험은 계획대로 되지 않았다.
Some people prefer cities; ____, others enjoy rural life.|in contrast|for example|as a result|in short|어떤 사람은 도시를 선호한다. 반대로 어떤 사람은 시골 생활을 즐긴다.
He missed three classes. ____, he failed the test.|As a result|For instance|In contrast|Otherwise|그는 수업을 세 번 빠졌다. 그 결과 시험에 떨어졌다.
Many animals sleep in winter. ____, bears rest for months.|For example|However|Instead|Nevertheless|많은 동물이 겨울에 잠을 잔다. 예를 들어 곰은 몇 달을 쉰다.
The task was hard. ____, they finished it on time.|Nevertheless|Therefore|For example|Similarly|그 일은 힘들었다. 그럼에도 그들은 제시간에 끝냈다.
You should save your file often; ____, you may lose it.|otherwise|therefore|similarly|likewise|파일을 자주 저장해야 한다. 그렇지 않으면 잃을 수도 있다.
Plastic takes centuries to ____.|decompose|compose|expose|impose|플라스틱은 분해되는 데 수백 년이 걸린다.
Critics ____ the film for its lack of originality.|criticized|praised|admired|celebrated|비평가들은 독창성이 부족하다며 그 영화를 비판했다.
Trust is easily lost but hard to ____.|regain|regret|retreat|refuse|신뢰는 쉽게 잃지만 되찾기는 어렵다.
The government plans to ____ a tax on sugary drinks.|impose|dispose|suppose|compose|정부는 단 음료에 세금을 부과할 계획이다.
We cannot ____ the value of early education.|overstate|overcome|overtake|oversleep|조기 교육의 가치는 아무리 강조해도 지나치지 않다.
Bees play a vital ____ in producing our food.|role|rule|roll|row|벌은 우리의 식량을 생산하는 데 중요한 역할을 한다.
The students ____ of five different nationalities.|consist|compose|include|contain|그 학생들은 다섯 개의 다른 국적으로 이루어져 있다.
His words did not ____ with his actions.|correspond|respond|depend|suspend|그의 말은 행동과 일치하지 않았다.
Water pollution poses a serious ____ to marine life.|threat|thread|treat|throat|수질 오염은 해양 생물에 심각한 위협이 된다.
Her success came at the ____ of her health.|expense|expanse|expert|expression|그녀의 성공은 건강을 대가로 얻은 것이었다.
The ____ of the story is that honesty pays.|moral|morale|mortal|mural|그 이야기의 교훈은 정직하면 보답을 받는다는 것이다.`)
  };
  // 비슷한 세 단어 | 반대말 | 품사 | 세 단어의 뜻 | 반대말의 뜻
  const odd = {
    mid: lines(`big, large, huge|tiny|a|큰|아주 작은
happy, glad, pleased|upset|a|기쁜|속상한
smart, clever, bright|foolish|a|똑똑한|어리석은
fast, quick, rapid|slow|a|빠른|느린
start, begin, open|finish|v|시작하다|끝내다
sad, unhappy, blue|cheerful|a|슬픈|쾌활한
choose, select, pick|refuse|v|고르다|거절하다
hard, difficult, tough|easy|a|어려운|쉬운
angry, mad, annoyed|calm|a|화난|차분한
beautiful, pretty, lovely|ugly|a|아름다운|못생긴
repair, fix, mend|break|v|고치다|부수다
silent, quiet, still|noisy|a|조용한|시끄러운
sick, ill, unwell|healthy|a|아픈|건강한
wealthy, rich, well-off|poor|a|부유한|가난한
gift, present, reward|problem|n|받는 것(선물, 보상)|문제
scared, afraid, frightened|brave|a|무서워하는|용감한
correct, right, true|wrong|a|맞는|틀린
strange, odd, unusual|common|a|이상한|흔한
help, assist, support|disturb|v|돕다|방해하다
famous, well-known, popular|unknown|a|유명한|알려지지 않은`),
    high: lines(`abundant, plentiful, ample|scarce|a|풍부한|부족한
diminish, decrease, decline|expand|v|줄어들다|확장하다
crucial, vital, essential|trivial|a|매우 중요한|사소한
prohibit, ban, forbid|permit|v|금지하다|허락하다
enhance, improve, boost|impair|v|향상시키다|손상시키다
hostile, unfriendly, aggressive|amiable|a|적대적인|상냥한
acquire, obtain, gain|forfeit|v|얻다|잃다, 박탈당하다
reveal, disclose, expose|conceal|v|드러내다|감추다
precise, accurate, exact|vague|a|정확한|모호한
sustain, maintain, preserve|destroy|v|유지하다|파괴하다
diverse, varied, assorted|uniform|a|다양한|균일한
temporary, brief, momentary|permanent|a|일시적인|영구적인
reluctant, unwilling, hesitant|eager|a|꺼리는|열심인, 간절한
artificial, synthetic, man-made|natural|a|인공의|자연의
obstacle, barrier, hurdle|aid|n|장애물|도움
consequence, result, outcome|cause|n|결과|원인
emphasize, stress, highlight|overlook|v|강조하다|간과하다
generous, giving, charitable|selfish|a|너그러운|이기적인
collapse, crumble, fall apart|endure|v|무너지다|견디다
assume, suppose, presume|verify|v|추정하다|확인하다, 검증하다`)
  };
  /* 중학교 내신 유형: pairs = 옳은 문장 | 틀린 문장 | 설명, talk = 대화, read = 짧은 글
     고등학교 모의고사 유형: 지문 하나로 요지·제목·빈칸·순서·삽입·무관한 문장 문제를 만듭니다. 지문은 모두 새로 쓴 글입니다. */
  const exam = {
    mid: { pairs: lines(`She has lived here since 2015.|She has lived here for 2015.|시작한 때를 나타낼 때는 since를 써요.
He is taller than his brother.|He is more tall than his brother.|tall의 비교급은 taller예요.
I enjoy playing the piano.|I enjoy to play the piano.|enjoy 뒤에는 동명사(-ing)를 써요.
We decided to go home.|We decided going home.|decide 뒤에는 to부정사를 써요.
There are many people in the park.|There are much people in the park.|셀 수 있는 명사의 복수형 앞에는 many를 써요.
My mom made me clean my room.|My mom made me to clean my room.|사역동사 make는 목적격 보어로 동사원형을 써요.
I saw him dancing on the stage.|I saw him to dance on the stage.|지각동사 see는 목적격 보어로 동사원형이나 -ing를 써요.
The letter was written by Tom.|The letter was wrote by Tom.|수동태는 be동사 뒤에 과거분사(written)를 써요.
If it rains tomorrow, we will stay home.|If it will rain tomorrow, we will stay home.|조건을 나타내는 if절에서는 미래의 일도 현재 시제로 써요.
He asked me where I lived.|He asked me where did I live.|간접의문문은 '의문사 + 주어 + 동사' 순서예요.
Neither he nor I am wrong.|Neither he nor I is wrong.|neither A nor B는 B에 동사를 맞춰요.
Each of the boys has a ball.|Each of the boys have a ball.|each는 단수로 취급해요.
She is interested in music.|She is interesting in music.|사람이 흥미를 느낄 때는 interested를 써요.
The game was exciting.|The game was excited.|감정을 일으키는 것에는 -ing 꼴을 써요.
It is kind of you to say so.|It is kind for you to say so.|사람의 성격을 나타내는 형용사 뒤에는 of를 써요.
I have been to Paris twice.|I have gone to Paris twice.|가 본 경험은 have been to로 나타내요.
He finished his homework two hours ago.|He has finished his homework two hours ago.|ago는 과거 시제와 함께 써요.
This is the house which my uncle built.|This is the house who my uncle built.|사물을 받는 관계대명사는 which나 that이에요.
The girl whose bag is red is Mina.|The girl who bag is red is Mina.|소유를 나타내는 관계대명사는 whose예요.
You had better take a rest.|You had better to take a rest.|had better 뒤에는 동사원형을 써요.
He used to play tennis after school.|He used to playing tennis after school.|'~하곤 했다'는 used to 뒤에 동사원형을 써요.
I am used to getting up early.|I am used to get up early.|'~에 익숙하다'는 be used to 뒤에 -ing를 써요.
She stopped talking when I came in.|She stopped talk when I came in.|'~하던 것을 멈추다'는 stop 뒤에 -ing를 써요.
This is the most interesting book of all.|This is the interestingest book of all.|긴 형용사의 최상급은 the most를 붙여요.
Tom is as old as my brother.|Tom is as older as my brother.|as와 as 사이에는 원급을 써요.
He speaks English well.|He speaks English good.|동사를 꾸밀 때는 부사 well을 써요.
The soup smells good.|The soup smells well.|smell 같은 감각동사 뒤에는 형용사를 써요.
What a cute puppy it is!|How a cute puppy it is!|명사가 있는 감탄문은 What으로 시작해요.
She doesn't like milk, does she?|She doesn't like milk, doesn't she?|앞이 부정이면 부가의문문은 긍정으로 써요.
I want you to come early.|I want you come early.|want의 목적격 보어는 to부정사예요.
He gave a present to me.|He gave a present for me.|give는 간접목적어 앞에 to를 써요.
My mom bought a bike for me.|My mom bought a bike to me.|buy는 간접목적어 앞에 for를 써요.
I have something important to tell you.|I have important something to tell you.|-thing으로 끝나는 말은 형용사가 뒤에서 꾸며요.
Both Jane and Tom are students.|Both Jane and Tom is students.|both A and B는 복수로 취급해요.
Bread is made from wheat.|Bread is made to wheat.|재료의 성질이 바뀌면 be made from을 써요.
He went out without saying goodbye.|He went out without say goodbye.|전치사 뒤에는 동명사를 써요.
I wish I had a brother.|I wish I have a brother.|현재 사실과 반대되는 소망은 I wish + 과거형이에요.
Turn it off, please.|Turn off it, please.|목적어가 대명사이면 동사와 부사 사이에 써요.
Two-thirds of the students like pizza.|Two-thirds of the students likes pizza.|분수 뒤의 명사가 복수이면 동사도 복수예요.
Ten dollars is enough.|Ten dollars are enough.|금액 전체를 하나로 보아 단수로 취급해요.`),
    talk: lines(`A: How have you been? / B: ____|I've been great, thanks.|By bus.|It's Monday.|At seven o'clock.|안부를 묻는 말에 대한 대답이에요.
A: May I take your order? / B: ____|Yes, I'll have a cheeseburger.|No, I'm not hungry yesterday.|It takes ten minutes.|You're welcome.|식당에서 주문을 받는 말이에요.
A: What's wrong? You look sad. / B: ____|I lost my cell phone.|I'm looking at the sky.|That's a good idea.|Nice to meet you.|무슨 일이 있는지 묻고 있어요.
A: Thank you for helping me. / B: ____|My pleasure.|That's too bad.|I'm afraid not.|Same to you.|고맙다는 말에 대한 대답이에요.
A: How can I get to the post office? / B: ____|Go straight and turn left.|It opens at nine.|I sent a letter.|It's five dollars.|길을 묻고 있어요.
A: Would you like some more cake? / B: ____|No, thanks. I'm full.|Yes, I am a cook.|I made it yesterday.|No, it isn't.|음식을 권하는 말이에요.
A: What do you do in your free time? / B: ____|I usually play badminton.|I'm a student.|I'm fine, thank you.|It's free.|여가 시간에 하는 일을 묻고 있어요.
A: I have a big test tomorrow. / B: ____|Good luck!|Congratulations!|Long time no see.|Help yourself.|시험을 앞둔 사람에게 행운을 빌어요.
A: I won first prize in the contest! / B: ____|Congratulations!|That's a shame.|Never mind.|Take care.|축하할 일이에요.
A: Do you mind if I sit here? / B: ____|Not at all. Go ahead.|Yes, please sit.|I sat there.|No, you can't go.|mind에 허락할 때는 부정으로 답해요.
A: Why don't we go swimming this Saturday? / B: ____|I'd love to, but I have other plans.|Because it is Saturday.|I swam last year.|Yes, I do.|제안에 정중하게 거절하는 말이에요.
A: How much are these shoes? / B: ____|They're 30 dollars.|They're too big.|It's 30 minutes.|I like them.|가격을 묻고 있어요.
A: What time shall we meet? / B: ____|How about at three?|At the bus stop.|With my sister.|For two hours.|만날 시간을 정하고 있어요.
A: Can you speak more slowly? / B: ____|Sure. I'm sorry.|I speak Korean.|No, I'm slow.|It is slow.|천천히 말해 달라는 부탁이에요.
A: I'm sorry I'm late. / B: ____|That's all right.|You're welcome.|Yes, I am.|Good for you.|사과를 받아 주는 말이에요.
A: What does your sister look like? / B: ____|She is tall and has curly hair.|She likes pizza.|She is kind and honest.|She looks at me.|look like는 생김새를 묻는 말이에요.
A: What is your sister like? / B: ____|She is friendly and funny.|She likes me.|She has long hair and a red bag.|She is in the kitchen.|What is ~ like?는 성격을 묻는 말이에요.
A: Have you ever been to Gyeongju? / B: ____|Yes, I have. It was wonderful.|Yes, I do.|No, I didn't.|I will go home.|현재완료로 물으면 have로 대답해요.
A: Which do you prefer, tea or coffee? / B: ____|I prefer tea.|Yes, I do.|Both of us.|It's hot.|둘 중 더 좋아하는 것을 묻고 있어요.
A: Hello, may I speak to Jenny? / B: ____|This is she speaking.|I am speaking English.|She speaks well.|Nice to see you.|전화에서 본인일 때 쓰는 말이에요.
A: I can't find my glasses. / B: ____|Where did you last see them?|I can see well.|They are expensive.|Put on your coat.|물건을 찾는 사람에게 할 말이에요.
A: How often do you exercise? / B: ____|Twice a week.|For two hours.|Two years ago.|In the park.|횟수를 묻고 있어요.
A: What's the weather like in London? / B: ____|It's cloudy and cold.|I like London.|It's in England.|It's far from here.|날씨를 묻고 있어요.
A: Do you think I can pass the audition? / B: ____|Of course. I believe in you.|Yes, I passed it.|It was yesterday.|No, thank you.|격려하는 말이에요.
다음 중 의미가 나머지와 다른 표현은?|What is your job?|What's the matter?|What's wrong?|What happened to you?|나머지는 무슨 일이 있는지 묻고, What is your job?은 직업을 물어요.
다음 중 제안하는 말이 아닌 것은?|Do you know the way?|How about playing chess?|Let's play chess.|Why don't we play chess?|Do you know the way?는 길을 아는지 묻는 말이에요.
단어의 관계가 나머지와 다른 것은?|big - large|happy - sad|hot - cold|early - late|big과 large는 비슷한말, 나머지는 반대말이에요.
단어의 관계가 나머지와 다른 것은?|care - careful|teach - teacher|sing - singer|write - writer|careful은 형용사이고, 나머지는 '~하는 사람'이에요.
동사의 과거형이 바르게 짝지어진 것은?|catch - caught|teach - teached|bring - brang|think - thinked|catch - caught - caught로 변해요.
복수형이 바르게 짝지어진 것은?|child - children|foot - foots|mouse - mouses|tooth - tooths|foot - feet, mouse - mice, tooth - teeth예요.`),
    read: [
      { p: "My name is Hana. Last Saturday, I volunteered at an animal shelter with my cousin. At first, I was nervous because some of the dogs barked loudly. A worker named Mr. Kim taught us how to walk them. I walked a brown dog called Coco. When it was time to leave, Coco did not want to let go of my sleeve. I promised to visit her again next month.",
        yes: ["Hana는 사촌과 함께 봉사 활동을 했다", "처음에는 긴장했다", "Mr. Kim이 개를 산책시키는 법을 가르쳐 주었다", "다음 달에 다시 오겠다고 약속했다"],
        no: ["Hana는 일요일에 봉사 활동을 했다", "Coco는 하얀 개다", "Hana는 처음부터 전혀 떨리지 않았다", "Coco는 Hana를 보고 달아났다"],
        q: [["글의 제목으로 가장 알맞은 것은?", "A Day at the Animal Shelter", "How to Train Your Dog", "My Cousin's New Job", "Why Dogs Bark"], ["밑줄 친 them이 가리키는 것은? 'taught us how to walk them'", "the dogs", "the workers", "my cousins", "the sleeves"]] },
      { p: "Do you often forget to drink water? Water helps your body stay cool and carries food to every part of your body. Doctors say that most teenagers need about eight cups a day. If you do not drink enough, you may feel tired or get a headache. Try to carry a bottle with you and take small sips often. Soda and sweet drinks are not a good choice because they have a lot of sugar.",
        yes: ["물은 몸을 시원하게 유지하도록 돕는다", "물이 부족하면 피곤하거나 머리가 아플 수 있다", "물병을 가지고 다니라고 권한다", "단 음료에는 설탕이 많다"],
        no: ["십 대에게는 하루 두 잔이면 충분하다", "한꺼번에 많이 마시라고 권한다", "탄산음료를 좋은 선택으로 추천한다", "물은 음식을 몸 곳곳에 나르는 일과 관계가 없다"],
        q: [["글의 목적으로 가장 알맞은 것은?", "물을 충분히 마시라고 권하려고", "물병을 광고하려고", "두통약을 소개하려고", "요리법을 설명하려고"], ["글의 주제로 가장 알맞은 것은?", "the importance of drinking water", "how to make soda", "the history of bottles", "why teenagers sleep late"]] },
      { p: "Dear Editor, I am a student at Green Middle School. Many cars drive too fast on the road in front of our school. Last week, a first-year student was almost hit by a car. There is no traffic light near the school gate. I think the city should put one there as soon as possible. Please share this letter in your newspaper so that more people can know about the problem. Sincerely, Minjun",
        yes: ["Minjun은 중학생이다", "지난주에 1학년 학생이 차에 치일 뻔했다", "교문 근처에 신호등이 없다", "신문에 편지를 실어 달라고 부탁한다"],
        no: ["Minjun은 신문사 기자다", "학교 앞에는 차가 거의 다니지 않는다", "교문 앞에 신호등이 이미 두 개 있다", "Minjun은 도로를 넓혀 달라고 요구한다"],
        q: [["Minjun이 편지를 쓴 목적은?", "학교 앞에 신호등을 설치하자고 알리려고", "친구를 신문사에 소개하려고", "운전 방법을 배우려고", "신문 구독을 취소하려고"], ["Minjun의 심정으로 가장 알맞은 것은?", "worried", "bored", "proud", "relaxed"]] },
      { p: "In Finland, there is an unusual contest every summer. People throw their old cell phones as far as they can! The contest began in 2000. Some people join to win, and others join for fun. In the freestyle event, judges give points for creative moves. After the contest, all the phones are collected and recycled. It is a funny event, but it also teaches people not to throw away electronics carelessly.",
        yes: ["대회는 핀란드에서 열린다", "2000년에 시작되었다", "자유형 종목에서는 심사위원이 점수를 준다", "대회가 끝나면 휴대 전화를 재활용한다"],
        no: ["대회는 겨울에 열린다", "새 휴대 전화만 던질 수 있다", "참가자는 모두 상을 타려고 참가한다", "던진 휴대 전화는 그대로 버린다"],
        q: [["글의 제목으로 가장 알맞은 것은?", "A Strange Phone-Throwing Contest", "How to Buy a New Phone", "The First Phone in Finland", "Winter Sports for Everyone"], ["이 대회의 교훈으로 글에 나온 것은?", "전자 제품을 함부로 버리지 말자", "휴대 전화를 오래 쓰지 말자", "여름에 운동하자", "상을 많이 받자"]] },
      { p: "Jinho loved basketball, but he was the shortest player on his team. He often sat on the bench during games. Instead of giving up, he practiced shooting for an hour every morning before school. Months later, in the final game, the best player hurt his ankle. The coach called Jinho's name. With only five seconds left, Jinho threw the ball from far away. It went in! His teammates lifted him up and cheered.",
        yes: ["Jinho는 팀에서 키가 가장 작았다", "매일 아침 한 시간씩 슛을 연습했다", "가장 잘하는 선수가 발목을 다쳤다", "Jinho가 마지막에 골을 넣었다"],
        no: ["Jinho는 항상 경기에 나갔다", "Jinho는 방과 후에만 연습했다", "코치는 Jinho를 부르지 않았다", "Jinho의 마지막 슛은 빗나갔다"],
        q: [["글의 교훈으로 가장 알맞은 것은?", "꾸준히 노력하면 기회가 왔을 때 잡을 수 있다", "키가 커야 농구를 잘할 수 있다", "아침에는 푹 자야 한다", "혼자 하는 운동이 더 좋다"], ["글의 마지막에 Jinho가 느꼈을 심정은?", "proud and happy", "sad and lonely", "angry", "scared"]] },
      { p: "Why do cats sleep so much? Most cats sleep twelve to sixteen hours a day. Long ago, wild cats had to hunt for food. Hunting takes a lot of energy, so they saved energy by sleeping. House cats do not need to hunt, but they still have this habit. Even when they are sleeping, their ears can move toward a sound. This means that they are ready to wake up quickly.",
        yes: ["대부분의 고양이는 하루 12~16시간을 잔다", "야생 고양이는 잠을 자며 에너지를 아꼈다", "집고양이에게도 이 습관이 남아 있다", "고양이는 자는 동안에도 소리에 귀를 움직인다"],
        no: ["고양이는 하루에 여섯 시간만 잔다", "집고양이는 반드시 사냥을 해야 한다", "사냥에는 에너지가 거의 들지 않는다", "잠든 고양이는 소리를 전혀 듣지 못한다"],
        q: [["글의 주제로 가장 알맞은 것은?", "고양이가 잠을 많이 자는 까닭", "고양이를 훈련하는 방법", "고양이와 개의 차이", "고양이가 좋아하는 먹이"], ["글에서 this habit이 가리키는 것은?", "sleeping a lot", "hunting at night", "moving their ears", "eating fast"]] },
      { p: "Welcome to Sunny Farm! You can pick strawberries here from March to May. The farm is open from 9 a.m. to 5 p.m., and it is closed on Mondays. Tickets are 10 dollars for adults and 6 dollars for students. You can take home one basket of strawberries. Please do not bring pets. If it rains heavily, the farm will be closed, so check our website before you visit.",
        yes: ["딸기 따기는 3월부터 5월까지 할 수 있다", "월요일에는 문을 닫는다", "딸기 한 바구니를 가져갈 수 있다", "방문 전에 웹사이트를 확인하라고 한다"],
        no: ["학생 입장료는 10달러다", "반려동물을 데려올 수 있다", "오후 7시까지 문을 연다", "비가 많이 와도 항상 문을 연다"],
        q: [["어른 한 명과 학생 두 명의 입장료는 모두 얼마인가?", "22달러", "16달러", "26달러", "32달러"], ["이 글의 종류로 알맞은 것은?", "안내문", "일기", "소설", "뉴스 기사"]] },
      { p: "Mia moved to Korea two years ago. At first, she could not read any signs, and she felt lonely at school. One day, her classmate Sora gave her a small notebook. In it, Sora had written Korean words with cute pictures. Mia studied it every night. Now she can speak Korean well, and she makes picture notebooks for other new students.",
        yes: ["Mia는 2년 전에 한국으로 왔다", "Sora는 Mia와 같은 반 친구다", "공책에는 그림과 한국어 단어가 있었다", "Mia는 새로 온 학생들을 위해 공책을 만든다"],
        no: ["Mia는 처음부터 한국어를 잘 읽었다", "Mia가 Sora에게 공책을 주었다", "Mia는 공책을 한 번도 보지 않았다", "Mia는 지금도 한국어를 전혀 못 한다"],
        q: [["글의 제목으로 가장 알맞은 것은?", "A Small Notebook, a Big Help", "How to Draw Cute Pictures", "Sora Moves to America", "The Best School in Korea"], ["글에서 Mia의 심정 변화로 알맞은 것은?", "lonely → thankful", "happy → angry", "excited → bored", "calm → scared"]] }
    ] },
    high: { pairs: lines(`Not only did he sing, but he also danced.|Not only he sang, but he also danced.|부정어구가 앞에 오면 주어와 조동사의 순서가 바뀌어요.
The number of cars is increasing.|The number of cars are increasing.|the number of는 '~의 수'라는 뜻으로 단수예요.
A number of students were absent.|A number of students was absent.|a number of는 '많은'이라는 뜻으로 복수예요.
What he said is true.|That he said is true.|said의 목적어가 없으므로 선행사를 포함한 What이 필요해요.
I believe that honesty matters.|I believe what honesty matters.|뒤가 완전한 문장이면 접속사 that을 써요.
The house where I live is small.|The house which I live is small.|뒤가 완전한 문장이면 관계부사 where를 써요.
Surrounded by trees, the house was quiet.|Surrounding by trees, the house was quiet.|집이 둘러싸인 것이므로 과거분사를 써요.
She suggested that he see a doctor.|She suggested that he saw a doctor.|제안의 suggest 뒤 that절에는 (should) 동사원형을 써요.
He must have forgotten the meeting.|He must forgot the meeting.|과거의 강한 추측은 must have + 과거분사예요.
You should have told me earlier.|You should told me earlier.|과거의 후회나 유감은 should have + 과거분사예요.
Had I known, I would have helped.|Have I known, I would have helped.|if를 생략한 가정법 과거완료는 Had로 시작해요.
The boy, along with his friends, is coming.|The boy, along with his friends, are coming.|along with로 이어진 말은 수에 영향을 주지 않아요.
Hardly had we arrived when it began to rain.|Hardly we had arrived when it began to rain.|Hardly가 앞에 오면 주어와 had의 순서가 바뀌어요.
It was in 1990 that he was born.|It was in 1990 what he was born.|강조 구문은 It was ~ that으로 써요.
The more you read, the wiser you become.|The more you read, the wise you become.|'~할수록 더 ~하다'는 the 비교급, the 비교급이에요.
He is known for being generous.|He is known for be generous.|전치사 뒤에는 동명사를 써요.
I found the box empty.|I found the box emptily.|목적격 보어 자리에는 형용사를 써요.
The data were collected carefully.|The data were collected careful.|동사를 꾸미는 말은 부사예요.
She had her hair cut.|She had her hair cutting.|머리가 잘리는 것이므로 과거분사를 써요.
Most of the information is useful.|Most of the information are useful.|information은 셀 수 없는 명사라 단수예요.
Living alone, he often feels lonely.|Lived alone, he often feels lonely.|그가 사는 것이므로 현재분사를 써요.
Whoever comes first will get a prize.|Whomever comes first will get a prize.|comes의 주어 역할이므로 Whoever를 써요.
The problem is too difficult to solve.|The problem is too difficult to solve it.|주어가 solve의 목적어이므로 it을 다시 쓰지 않아요.
There seems to be a mistake.|There seem to be a mistake.|뒤의 a mistake가 단수이므로 seems예요.
Never have I seen such a view.|Never I have seen such a view.|Never가 앞에 오면 주어와 have의 순서가 바뀌어요.
He avoided making eye contact.|He avoided to make eye contact.|avoid 뒤에는 동명사를 써요.
The film was so moving that I cried.|The film was so moved that I cried.|감동을 주는 것이므로 moving이에요.
Every student and teacher was present.|Every student and teacher were present.|every로 시작하면 단수로 취급해요.
Her voice is softer than that of her sister.|Her voice is softer than those of her sister.|단수 명사 voice를 받으므로 that이에요.
We have no choice but to wait.|We have no choice but waiting.|have no choice but 뒤에는 to부정사를 써요.
This is the reason why he left.|This is the reason which he left.|뒤가 완전한 문장이므로 관계부사 why를 써요.
The students were seen to enter the room.|The students were seen enter the room.|지각동사가 수동태가 되면 to부정사를 써요.
He explained the rule to us.|He explained us the rule.|explain은 목적어를 두 개 쓸 수 없어요.
They discussed the issue.|They discussed about the issue.|discuss는 전치사 없이 목적어를 써요.
She resembles her mother.|She resembles with her mother.|resemble은 전치사 없이 목적어를 써요.
Despite the rain, we went out.|Despite it rained, we went out.|despite 뒤에는 명사를 써요. 문장이 오려면 although를 써요.`),
    read: [
      { gist: ["많은 사람과 함께 일하면 책임이 나뉘어 개인의 노력이 줄 수 있다", "큰 집단일수록 항상 더 좋은 결과를 낸다", "혼자 일하는 사람은 창의적이지 않다", "경쟁은 집단의 노력을 없앤다"],
        title: ["Why People Try Less in Groups", "The Joy of Pulling Ropes", "How to Win Every Contest", "Strong Leaders Are Born"],
        s: ["When people work in a group, they do not always give their best effort.", "In one famous experiment, people were asked to pull a rope as hard as they could.", "When they pulled alone, they used nearly all of their strength.", "However, when others joined them, each person pulled a little less.", "This happened because each member felt less responsible for the result.", "To prevent this problem, leaders should make every member's contribution visible."],
        blank: [4, "responsible", "curious", "grateful", "excited"],
        put: 3, off: "Ropes were first made from grass thousands of years ago." },
      { gist: ["실수는 뇌가 배우도록 돕는 중요한 신호이다", "실수를 하지 않는 학생이 가장 잘 배운다", "시험은 학습에 도움이 되지 않는다", "뇌는 어른이 되면 변하지 않는다"],
        title: ["Mistakes: Fuel for Learning", "How to Avoid Every Error", "The Brain Never Changes", "Why Tests Are Useless"],
        s: ["Most students believe that making mistakes is a sign of failure.", "Yet studies of the brain suggest something quite different.", "When we make an error, the brain becomes more active than when we are correct.", "This extra activity helps the brain build new connections.", "Because of these new connections, we remember the right answer longer.", "Therefore, teachers should treat errors as opportunities rather than as problems."],
        blank: [5, "opportunities", "punishments", "accidents", "secrets"],
        put: 3, off: "The human brain weighs about as much as a small melon." },
      { gist: ["선택할 것이 너무 많으면 오히려 결정하기 어렵고 만족도 줄어든다", "선택지는 많을수록 좋다", "잼은 건강에 나쁘다", "가게는 물건값을 내려야 한다"],
        title: ["When More Choice Means Less Happiness", "The Best Jam in Town", "Shopping Makes Us Smart", "Free Samples Never Work"],
        s: ["We usually think that having more choices makes us happier.", "A study in a grocery store tested this idea by offering shoppers samples of jam.", "On one day, twenty-four kinds of jam were displayed, and on another day, only six.", "The larger display attracted more people, but few of them actually bought anything.", "In contrast, many of those who saw the smaller display bought a jar.", "The result shows that too many options can make it difficult to decide."],
        blank: [5, "difficult", "natural", "cheap", "exciting"],
        put: 4, off: "Strawberries grow best in cool and sunny places." },
      { gist: ["도시의 나무는 온도를 낮추고 공기를 깨끗하게 해 사람들에게 도움이 된다", "도시에는 더 많은 도로가 필요하다", "나무는 시골에서만 자랄 수 있다", "에어컨은 도시를 시원하게 한다"],
        title: ["City Trees: Natural Air Conditioners", "Why Forests Are Dangerous", "The Price of Summer", "Building Taller Towers"],
        s: ["Cities are often much hotter than the countryside around them.", "One reason is that concrete and asphalt absorb heat during the day.", "At night, these materials slowly release that heat into the air.", "Trees can help solve this problem by providing shade and releasing water vapor.", "In addition, their leaves remove harmful dust from the air.", "For this reason, many cities are now planting trees along their streets as a simple way to stay cool."],
        blank: [5, "cool", "rich", "busy", "dark"],
        put: 4, off: "Some people in the city enjoy going to concerts on weekends." },
      { gist: ["감사하는 마음을 적는 습관은 행복감을 높인다", "일기는 매일 길게 써야 한다", "불평은 건강에 도움이 된다", "돈이 많아야 감사할 수 있다"],
        title: ["Write Down Your Thanks, Feel Better", "How to Become a Famous Writer", "Complaining Is Healthy", "Money Buys Gratitude"],
        s: ["Feeling thankful may be good for more than just your manners.", "In one study, a group of people wrote down five things they were grateful for each week.", "Another group wrote about things that had annoyed them.", "After ten weeks, the first group reported feeling happier than the second.", "They even slept better and exercised more.", "These findings suggest that a small habit of gratitude can improve our lives."],
        blank: [5, "gratitude", "competition", "silence", "spending"],
        put: 4, off: "Paper was invented in China and later spread to Europe." },
      { gist: ["벌의 감소는 우리의 식량 생산을 위협한다", "벌은 사람에게 위험하므로 없애야 한다", "꿀은 건강에 가장 좋은 음식이다", "과일은 벌 없이도 잘 자란다"],
        title: ["Fewer Bees, Less Food", "Honey: The Sweetest Medicine", "How Bees Attack People", "Flowers Without Colors"],
        s: ["Bees do far more than produce honey.", "As they move from flower to flower, they carry pollen that plants need to make fruit.", "In fact, about one third of the food we eat depends on this work.", "Unfortunately, the number of bees has been falling in many countries.", "Scientists blame this decline on pesticides, disease, and the loss of wild flowers.", "Unless we protect bees, many of our favorite fruits may become rare and expensive."],
        blank: [5, "rare", "common", "fresh", "popular"],
        put: 2, off: "Bears are also famous for their love of sweet food." },
      { gist: ["낮잠은 짧게 자는 것이 좋다", "낮잠은 길수록 좋다", "밤에는 잠을 잘 필요가 없다", "커피는 낮잠보다 효과적이다"],
        title: ["The Power of a Short Nap", "Sleep All Afternoon", "Never Close Your Eyes", "Coffee Before Bed"],
        s: ["Many people feel sleepy in the early afternoon.", "A nap at this time can restore our energy and attention.", "However, the length of the nap makes a big difference.", "If we sleep for about twenty minutes, we wake up feeling fresh.", "If we sleep for an hour, on the other hand, we enter deep sleep and feel dull when we wake up.", "So the best nap is a short one."],
        blank: [5, "short", "late", "deep", "noisy"],
        put: 2, off: "Beds in the past were often filled with dry grass." },
      { gist: ["다른 사람의 이야기를 잘 듣는 것은 적극적인 행동이다", "말을 많이 하는 사람이 대화를 잘한다", "조언은 빨리 할수록 좋다", "침묵은 언제나 무례하다"],
        title: ["Listening Is an Active Skill", "Talk More, Win More", "Give Advice First", "The Danger of Silence"],
        s: ["Good conversation depends less on speaking than on listening.", "Many of us, however, use the time when others speak to plan our own reply.", "As a result, we miss much of what they are trying to tell us.", "Active listeners behave differently by asking questions and repeating key points.", "Such behavior tells the speaker that his or her words are valued.", "In this way, listening is not silence but a form of participation."],
        blank: [5, "participation", "resistance", "punishment", "entertainment"],
        put: 2, off: "The first telephones were large and heavy." },
      { gist: ["여행지의 문화를 존중하는 태도가 필요하다", "여행은 유명한 곳만 가야 한다", "외국어를 모르면 여행할 수 없다", "사진은 많이 찍을수록 좋다"],
        title: ["Be a Respectful Guest When You Travel", "Ten Famous Towers", "Travel Without Leaving Home", "Photos Are Forever"],
        s: ["Traveling gives us a chance to see how other people live.", "Yet some tourists treat a place as if it were only a background for their photos.", "They speak loudly in temples or enter private homes without asking.", "Such behavior can hurt the feelings of local residents.", "A thoughtful traveler learns the customs of a place before visiting it.", "After all, a tourist is a guest, and a good guest shows respect."],
        blank: [5, "respect", "money", "speed", "humor"],
        put: 3, off: "The price of plane tickets changes with the season." },
      { gist: ["기술은 편리하지만 기억을 기계에 맡기면 기억력이 약해질 수 있다", "스마트폰은 기억력을 높여 준다", "전화번호는 외울 필요가 전혀 없다", "지도 앱은 언제나 틀린다"],
        title: ["Are We Letting Machines Remember for Us?", "How to Fix a Broken Phone", "The Longest Phone Number", "Maps of the Ancient World"],
        s: ["Not long ago, people remembered dozens of phone numbers.", "Today, most of us cannot recall even the numbers of close friends.", "The reason is simple: our devices remember them for us.", "Researchers have found that we forget facts faster when we know they are saved somewhere.", "In other words, the brain does not try hard to keep what a machine already keeps.", "While technology is convenient, we should sometimes exercise our own memory."],
        blank: [5, "exercise", "erase", "sell", "hide"],
        put: 2, off: "Many phones are now made with stronger glass." },
      { gist: ["일을 작게 나누면 미루는 습관을 이길 수 있다", "미루는 습관은 고칠 수 없다", "큰 목표만이 사람을 움직인다", "마감이 없어야 일을 잘한다"],
        title: ["Beat Delay One Small Step at a Time", "Big Dreams Only", "The Benefits of Missing Deadlines", "Why Desks Must Be Clean"],
        s: ["Putting off important work is a problem that almost everyone shares.", "It often happens not because we are lazy but because the task looks too big.", "When a job seems impossible, we look for easier things to do.", "One way to escape this trap is to divide the job into small steps.", "Writing one paragraph, for example, feels much easier than writing a whole report.", "Once we finish the first step, the next one feels less frightening."],
        blank: [5, "frightening", "valuable", "useful", "important"],
        put: 4, off: "Some offices give their workers free snacks." },
      { gist: ["음식의 색은 우리가 느끼는 맛에 영향을 준다", "맛은 혀로만 느낀다", "빨간 음식은 모두 맵다", "음료는 투명해야 한다"],
        title: ["We Taste with Our Eyes, Too", "Why Tongues Are Red", "Cooking Without Fire", "The Coldest Drink"],
        s: ["We tend to believe that taste comes only from the tongue.", "However, what we see also changes what we taste.", "In one test, people were given an orange-flavored drink that was colored purple.", "Many of them said that it tasted like grape.", "Their eyes had misled their tongues.", "Food companies know this well and choose the color of their products carefully."],
        blank: [5, "color", "weight", "name", "price"],
        put: 4, off: "Oranges contain a large amount of vitamin C." },
      { gist: ["운동은 몸뿐 아니라 뇌에도 도움이 된다", "운동은 저녁에만 해야 한다", "공부할 때는 움직이지 말아야 한다", "달리기는 무릎에 나쁘다"],
        title: ["Move Your Body, Sharpen Your Mind", "Running Is Dangerous", "Study Without Moving", "The Oldest Sport"],
        s: ["Everyone knows that exercise is good for the heart.", "Fewer people realize that it is also good for the brain.", "When we exercise, more blood and oxygen flow to the brain.", "This helps the parts of the brain that control memory grow stronger.", "In some schools, students who ran before class improved their reading scores.", "Thus, physical activity should be seen as part of learning, not as a break from it."],
        blank: [5, "learning", "fighting", "resting", "shopping"],
        put: 3, off: "Running shoes are sold in many different colors." },
      { gist: ["역사는 누가 기록했는지에 따라 달라지므로 비판적으로 읽어야 한다", "역사는 변하지 않는 사실만 담고 있다", "역사책은 한 권이면 충분하다", "전쟁의 승자는 기록을 남기지 않는다"],
        title: ["Whose Story Is History?", "The Only History Book You Need", "Winners Never Write", "Wars Without Reasons"],
        s: ["History is often described as a record of what happened in the past.", "But every record is made by someone with a particular point of view.", "The winners of a war, for instance, may describe it as a glorious victory.", "For those who lost, the same war may be remembered as a tragedy.", "Neither account is completely false, yet each leaves something out.", "That is why we need to compare several sources before we accept a story as true."],
        blank: [5, "compare", "burn", "memorize", "copy"],
        put: 3, off: "Ancient soldiers wore heavy metal clothes." },
      { gist: ["창의적인 생각은 새로운 결합에서 나온다", "창의력은 타고난 천재만 가진다", "옛것은 모두 버려야 한다", "발명은 우연히만 일어난다"],
        title: ["Creativity Means Connecting Old Ideas", "Born to Be a Genius", "Forget the Past", "Luck Makes Inventors"],
        s: ["People often imagine that creative ideas appear from nowhere.", "In reality, most new ideas are combinations of old ones.", "The printing press, for example, joined a wine press with movable letters.", "Neither part was new, but putting them together changed the world.", "Those who know about many different fields therefore have more pieces to combine.", "If you want to be creative, start by exploring things outside your own area."],
        blank: [5, "exploring", "avoiding", "forgetting", "selling"],
        put: 3, off: "Wine tastes better when it is kept in a cool place." },
      { gist: ["가격이 비싸다고 해서 반드시 품질이 좋은 것은 아니다", "비싼 약이 항상 효과가 크다", "싼 물건은 모두 나쁘다", "가격은 사람의 생각에 영향을 주지 않는다"],
        title: ["Does a Higher Price Mean Better Quality?", "Why Medicine Is Bitter", "How to Raise Prices", "Everything Should Be Free"],
        s: ["Price has a strange power over our judgment.", "In an experiment, two groups were given the same pain-relief pill.", "One group was told that the pill was expensive, and the other that it was cheap.", "Surprisingly, those who believed it was expensive reported less pain.", "The pill itself was no different, but their expectations were.", "The next time you choose a costly product, ask whether you are paying for quality or for a belief."],
        blank: [5, "belief", "color", "friend", "joke"],
        put: 3, off: "Doctors usually wear white coats at work." },
      { gist: ["작은 친절도 다른 사람에게 퍼져 나간다", "친절은 보답을 바랄 때만 의미가 있다", "낯선 사람은 도와주지 말아야 한다", "큰 도움만이 가치가 있다"],
        title: ["Kindness Is Contagious", "Never Trust Strangers", "Only Big Gifts Count", "The Cost of Coffee"],
        s: ["A single act of kindness can travel further than we imagine.", "One morning, a woman paid for the coffee of the stranger behind her in line.", "Moved by this, the stranger did the same for the next customer.", "The chain continued for more than three hours.", "None of these people knew one another, and none expected anything in return.", "The story reminds us that kindness can spread from person to person."],
        blank: [5, "spread", "disappear", "hurt", "hide"],
        put: 2, off: "Coffee beans are actually the seeds of a fruit." },
      { gist: ["언어가 사라지면 그 안에 담긴 지식과 문화도 함께 사라진다", "모든 사람이 한 언어만 써야 한다", "언어는 책에만 남기면 된다", "새로운 언어를 배우는 것은 쓸모없다"],
        title: ["What We Lose When a Language Dies", "One Language for All", "The Easiest Alphabet", "Learning Words in Your Sleep"],
        s: ["There are about seven thousand languages in the world today.", "Experts warn that nearly half of them may vanish by the end of this century.", "When the last speaker of a language dies, more than words is lost.", "Many languages contain unique knowledge about local plants, animals, and weather.", "Once this knowledge disappears, it is almost impossible to recover.", "Protecting small languages is thus a way of protecting human culture."],
        blank: [5, "culture", "traffic", "profit", "speed"],
        put: 4, off: "The longest word in English is difficult to spell." }
    ] }
  };
  window.GSQuiz = Object.assign(window.GSQuiz || {}, { english: { words, blanks, odd, exam } });
})();
