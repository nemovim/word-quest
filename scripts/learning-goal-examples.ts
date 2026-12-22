import type { PartOfSpeech } from '../src/lib/shared/types/voca.type.ts';

type LearningExampleEntry = {
	sourceText: string;
	targetText: string;
	sourceDefinition: string;
	targetDefinition: string;
	partOfSpeech?: PartOfSpeech;
	difficulty: number;
	pronunciation: string;
	examples: ReadonlyArray<readonly [korean: string, english: string]>;
};

export const LEARNING_EXAMPLE_ENTRIES: readonly LearningExampleEntry[] = [
	{
		sourceText: '표본 크기',
		targetText: 'sample size',
		difficulty: 3.4,
		pronunciation: '샘플 사이즈',
		sourceDefinition: '통계에서, 표본에 들어 있는 관측값이나 대상의 수.',
		targetDefinition:
			'In statistics, the number of observations or individuals included in a sample.',
		examples: [
			[
				'연구팀은 설문조사의 {{---}}를 200명으로 정했다.',
				'The researchers set the {{---}} for the survey at 200 participants.'
			],
			[
				'{{---}}가 작으면 추정치가 크게 달라질 수 있다.',
				'A small {{---}} can make the estimate more variable.'
			]
		]
	},
	{
		sourceText: '대조군',
		targetText: 'control group',
		difficulty: 3.7,
		pronunciation: '컨트롤 그룹',
		sourceDefinition: '실험에서, 처치의 효과를 비교하는 기준이 되는 집단.',
		targetDefinition:
			'In experimental statistics, the group used as a baseline to evaluate the effect of a treatment.',
		examples: [
			[
				'실험 처치를 받은 집단의 점수를 {{---}}의 점수와 비교했다.',
				'We compared the scores of the treated participants with those of the {{---}}.'
			],
			[
				'{{---}}에 속한 참가자는 평소와 같은 수업을 받았다.',
				'Participants in the {{---}} attended their usual classes.'
			]
		]
	},
	{
		sourceText: '처치군',
		targetText: 'treatment group',
		difficulty: 4.2,
		pronunciation: '트리트먼트 그룹',
		sourceDefinition: '통계적 실험에서, 효과를 알아보려는 처치를 받는 집단.',
		targetDefinition:
			'In a statistical experiment, the group that receives the intervention being studied.',
		examples: [
			[
				'{{---}}에 속한 학생만 새 학습 자료를 받았다.',
				'Only students in the {{---}} received the new learning materials.'
			],
			[
				'대조군의 변화가 작았고 {{---}}의 점수는 더 많이 올랐다.',
				'Scores changed little in the control group and rose more in the {{---}}.'
			]
		]
	},
	{
		sourceText: '무작위 표본',
		targetText: 'random sample',
		difficulty: 3.8,
		pronunciation: '랜덤 샘플',
		sourceDefinition: '통계에서, 우연에 기초한 절차에 따라 모집단에서 뽑은 표본.',
		targetDefinition:
			'In statistics, a sample drawn from a population using a chance-based selection procedure.',
		examples: [
			[
				'등록 명단에서 주민 500명을 {{---}}으로 뽑았다.',
				'We drew a {{---}} of 500 residents from the register.'
			],
			[
				'조사팀은 자원자만 모집하는 대신 {{---}}을 사용했다.',
				'The team used a {{---}} instead of recruiting only volunteers.'
			]
		]
	},
	{
		sourceText: '산술 평균',
		targetText: 'arithmetic mean',
		difficulty: 4.8,
		pronunciation: '애리스메틱 민',
		sourceDefinition: '통계에서, 모든 값을 더한 뒤 값의 개수로 나누어 얻는 값.',
		targetDefinition: 'In statistics, the sum of the values divided by the number of values.',
		examples: [
			['2, 4, 9의 {{---}}은 5다.', 'The {{---}} of 2, 4, and 9 is 5.'],
			[
				'측정값을 모두 더하고 열 개로 나누어 {{---}}을 구했다.',
				'We added the measurements and divided by ten to get the {{---}}.'
			]
		]
	},
	{
		sourceText: '중앙값',
		targetText: 'median',
		difficulty: 4.2,
		pronunciation: '미디언',
		sourceDefinition: '통계에서, 값들을 크기순으로 배열했을 때 가운데에 해당하는 값.',
		targetDefinition:
			'In statistics, the middle value of ordered data, or the average of the two middle values for an even number of observations.',
		examples: [
			[
				'2, 4, 9를 크기순으로 놓으면 {{---}}은 4다.',
				'For the ordered values 2, 4, and 9, the {{---}} is 4.'
			],
			[
				'대기 시간이 유난히 긴 사례가 있어 평균과 함께 {{---}}도 보고했다.',
				'Some patients waited unusually long, so we reported the {{---}} as well as the mean.'
			]
		]
	},
	{
		sourceText: '표준편차',
		targetText: 'standard deviation',
		difficulty: 4.7,
		pronunciation: '스탠더드 디비에이션',
		sourceDefinition:
			'통계에서, 분산의 제곱근으로 값들이 평균 주변에 얼마나 퍼져 있는지 나타내는 값.',
		targetDefinition:
			'In statistics, the square root of the variance, a measure of how spread out values are around their mean.',
		examples: [
			[
				'두 집단의 평균은 비슷했지만 A 집단의 {{---}}가 더 컸다.',
				'The groups had similar means, but group A had a larger {{---}}.'
			],
			[
				'분산의 제곱근을 구하면 {{---}}가 된다.',
				'Taking the square root of the variance gives the {{---}}.'
			]
		]
	},
	{
		sourceText: '신뢰구간',
		targetText: 'confidence interval',
		difficulty: 5.1,
		pronunciation: '칸피던스 인터벌',
		sourceDefinition:
			'통계에서, 표본으로 계산하며 같은 절차를 반복했을 때 정해진 비율로 모수를 포함하도록 만든 구간.',
		targetDefinition:
			'In statistics, an interval computed from a sample by a procedure designed to cover the true parameter at a stated rate over repeated sampling.',
		examples: [
			[
				'평균 차이의 추정값과 95% {{---}}을 함께 보고했다.',
				'We reported the estimated difference in means with a 95% {{---}}.'
			],
			[
				'같은 방법을 쓴다면 표본이 커질수록 대체로 {{---}}이 좁아진다.',
				'Using the same method, a larger sample generally gives a narrower {{---}}.'
			]
		]
	},
	{
		sourceText: '상관계수',
		targetText: 'correlation coefficient',
		difficulty: 5.5,
		pronunciation: '코럴레이션 코이피션트',
		sourceDefinition: '통계에서, 두 변수 사이 관계의 방향과 강도를 나타내는 수치.',
		targetDefinition:
			'In statistics, a number that describes the direction and strength of association between two variables.',
		examples: [
			[
				'피어슨 {{---}}가 음수이면 두 변수의 선형 관계가 음의 방향임을 뜻한다.',
				'A negative Pearson {{---}} indicates a negative linear association between the variables.'
			],
			[
				'공부 시간과 시험 점수 사이의 {{---}}를 계산했다.',
				'We calculated the {{---}} between study time and test scores.'
			]
		]
	},
	{
		sourceText: '통계적 유의성',
		targetText: 'statistical significance',
		difficulty: 5.6,
		pronunciation: '스터티스티컬 시그니피컨스',
		sourceDefinition:
			'통계에서, 관측 결과가 귀무가설과 얼마나 양립하는지를 미리 정한 유의수준으로 판단한 성질.',
		targetDefinition:
			'In statistics, the property of a result meeting a prespecified threshold of evidence against the null hypothesis.',
		examples: [
			[
				'작은 차이도 표본이 매우 크면 {{---}}을 얻을 수 있다.',
				'Even a small difference can reach {{---}} with a very large sample.'
			],
			[
				'연구팀은 {{---}}과 실제 효과의 크기를 구분했다.',
				'The team distinguished {{---}} from the practical size of the effect.'
			]
		]
	},
	{
		sourceText: '이상치',
		targetText: 'outlier',
		difficulty: 4.7,
		pronunciation: '아웃라이어',
		sourceDefinition: '통계에서, 다른 관측값들에 비해 두드러지게 멀리 떨어진 관측값.',
		targetDefinition:
			'In statistics, an observation that lies markedly far from the other observations.',
		examples: [
			[
				'다른 값은 모두 10에 가까워서 99는 눈에 띄는 {{---}}였다.',
				'All the other values were close to ten, so 99 was a clear {{---}}.'
			],
			[
				'상자그림에서 보이는 {{---}}가 입력 오류인지 확인했다.',
				'We checked whether the {{---}} in the box plot was a data entry error.'
			]
		]
	},
	{
		sourceText: '표본추출 편향',
		targetText: 'sampling bias',
		difficulty: 5.6,
		pronunciation: '샘플링 바이어스',
		sourceDefinition:
			'통계에서, 표본을 뽑는 과정이 특정 집단을 체계적으로 더 많이 또는 더 적게 포함해 생기는 편향.',
		targetDefinition:
			'In statistics, systematic distortion caused by a selection process that overrepresents or underrepresents some members of a population.',
		examples: [
			[
				'평일 낮에만 집으로 전화를 걸면 {{---}}이 생길 수 있다.',
				'Calling households only during weekday afternoons may introduce {{---}}.'
			],
			[
				'전화 조사만 하면 전화가 없는 사람들이 빠지는 {{---}}이 생길 수 있다.',
				'A phone-only survey can introduce {{---}} by excluding people without phones.'
			]
		]
	},
	{
		sourceText: '귀무가설',
		targetText: 'null hypothesis',
		difficulty: 6,
		pronunciation: '널 하이파서시스',
		sourceDefinition: '통계에서, 가설검정의 기준이며 흔히 효과나 차이가 없다고 설정하는 가설.',
		targetDefinition:
			'In a statistical test, the reference hypothesis, often stating that there is no effect or difference.',
		examples: [
			[
				'이 검정의 {{---}}은 두 집단의 모집단 평균이 같다는 것이다.',
				'The {{---}} for this test states that the two population means are equal.'
			],
			[
				'증거가 충분하지 않아 {{---}}을 기각하지 못했다.',
				'The evidence was insufficient to reject the {{---}}.'
			]
		]
	},
	{
		sourceText: '대립가설',
		targetText: 'alternative hypothesis',
		difficulty: 6.2,
		pronunciation: '얼터너티브 하이파서시스',
		sourceDefinition:
			'통계에서, 귀무가설과 대립하며 연구에서 검증하려는 효과나 차이를 나타내는 가설.',
		targetDefinition:
			'In a statistical test, a hypothesis opposed to the null hypothesis that specifies the effect or difference under consideration.',
		examples: [
			[
				'양측검정의 {{---}}은 두 모집단 평균이 다르다는 것이다.',
				'For a two-sided test, the {{---}} states that the two population means differ.'
			],
			[
				'검정 방향을 정하기 위해 자료를 보기 전에 {{---}}을 명시했다.',
				'We stated the {{---}} before examining the data to specify the direction of the test.'
			]
		]
	},
	{
		sourceText: '유의확률',
		targetText: 'p-value',
		difficulty: 5.9,
		pronunciation: '피 밸류',
		sourceDefinition:
			'통계에서, 귀무가설과 검정의 가정 아래에서 관측한 검정통계량만큼 또는 그보다 극단적인 값이 나올 확률.',
		targetDefinition:
			'In a statistical test, the probability, under the null hypothesis and model assumptions, of a test statistic at least as extreme as the observed one.',
		examples: [
			[
				'사전에 정한 유의수준과 {{---}}을 비교했다.',
				'We compared the {{---}} with the significance level specified in advance.'
			],
			[
				'작은 {{---}}이 효과가 크다는 뜻은 아니다.',
				'A small {{---}} does not imply a large effect.'
			]
		]
	},
	{
		sourceText: '효과 크기',
		targetText: 'effect size',
		difficulty: 5.6,
		pronunciation: '이펙트 사이즈',
		sourceDefinition: '통계에서, 차이 또는 관계가 얼마나 큰지를 수치로 나타낸 값.',
		targetDefinition:
			'In statistics, a numerical measure of the magnitude of a difference or association.',
		examples: [
			[
				'평균 차이가 어느 정도인지 보여주기 위해 표준화한 {{---}}를 보고했다.',
				'We reported a standardized {{---}} to show the magnitude of the difference in means.'
			],
			[
				'두 연구의 유의확률은 달랐지만 {{---}}는 비슷했다.',
				'The two studies had different p-values but a similar {{---}}.'
			]
		]
	},
	{
		sourceText: '선형 회귀',
		targetText: 'linear regression',
		difficulty: 6,
		pronunciation: '리니어 리그레션',
		sourceDefinition:
			'통계에서, 결과 변수와 설명 변수 사이의 관계를 계수에 대해 선형인 모형으로 추정하는 방법.',
		targetDefinition:
			'In statistics, a method that estimates the relationship between an outcome and predictors using a model linear in its coefficients.',
		examples: [
			[
				'연구팀은 {{---}}를 사용해 온도와 전력 사용량의 관계를 추정했다.',
				'The team used {{---}} to estimate the relationship between temperature and electricity use.'
			],
			[
				'하나의 설명 변수로 {{---}}를 적합하고 잔차를 점검했다.',
				'We fitted a {{---}} model with one predictor and examined its residuals.'
			]
		]
	},
	{
		sourceText: '확률분포',
		targetText: 'probability distribution',
		difficulty: 5.7,
		pronunciation: '프라버빌러티 디스트리뷰션',
		sourceDefinition: '통계에서, 확률변수가 어떤 값이나 범위에 속할 확률을 정하는 규칙.',
		targetDefinition:
			'In statistics, a rule that specifies how probability is assigned across the possible values of a random variable.',
		examples: [
			[
				'공정한 주사위 눈의 {{---}}에서는 각 눈의 확률이 6분의 1이다.',
				'In the {{---}} for a fair die, each face has probability one sixth.'
			],
			[
				'서로 다른 두 {{---}}를 비교하기 위해 각각에서 표본을 생성했다.',
				'We generated samples from each of two models to compare one {{---}} with the other.'
			]
		]
	},
	{
		sourceText: '이러한 결과는 다음을 시사한다',
		targetText: 'these findings suggest that',
		partOfSpeech: 'verb',
		difficulty: 4.3,
		pronunciation: '디즈 파인딩즈 서제스트 댓',
		sourceDefinition: '논문에서, 관측 결과에 근거해 가능한 해석을 신중하게 제시하는 표현.',
		targetDefinition:
			'In academic writing, a cautious way to introduce an interpretation supported by the observed results.',
		examples: [
			[
				'{{---}}. 짧은 복습도 단어 기억에 도움이 될 수 있다.',
				'Taken together, {{---}} even a brief review can help learners remember words.'
			],
			[
				'{{---}}. 일정을 유연하게 하면 출석률이 높아질 수 있다.',
				'Overall, {{---}} more flexible schedules may improve attendance.'
			]
		]
	},
	{
		sourceText: '다음과 일치한다',
		targetText: 'this is consistent with',
		partOfSpeech: 'verb',
		difficulty: 4.5,
		pronunciation: '디스 이즈 컨시스턴트 위드',
		sourceDefinition: '논문에서, 결과나 관찰이 앞선 연구나 설명과 서로 들어맞는다고 소개하는 표현.',
		targetDefinition:
			'In academic writing, a way to say that an observation agrees with a previous result or explanation.',
		examples: [
			[
				'{{---}}. 앞선 두 연구에서도 같은 경향이 보고되었다.',
				'For this age group, {{---}} the pattern reported in two earlier studies.'
			],
			[
				'{{---}}. 모형은 기온이 오를수록 사용량이 줄어들 것으로 예측했다.',
				'In this case, {{---}} the model’s prediction that usage falls as temperatures rise.'
			]
		]
	},
	{
		sourceText: '다음 점에 유의해야 한다',
		targetText: 'it should be noted that',
		partOfSpeech: 'verb',
		difficulty: 4.3,
		pronunciation: '잇 슈드 비 노티드 댓',
		sourceDefinition: '논문에서, 결과를 읽을 때 함께 고려해야 할 주의점이나 한계를 소개하는 표현.',
		targetDefinition:
			'In academic writing, an expression that draws attention to a qualification or limitation.',
		examples: [
			[
				'{{---}}. 조사 대상은 한 지역에 한정됐다.',
				'However, {{---}} the survey covered only one region.'
			],
			[
				'{{---}}. 두 장비의 정밀도는 서로 달랐다.',
				'When comparing the readings, {{---}} the two instruments had different levels of precision.'
			]
		]
	},
	{
		sourceText: '결과를 보면',
		targetText: 'the results indicate that',
		partOfSpeech: 'verb',
		difficulty: 4.4,
		pronunciation: '더 리절츠 인디케이트 댓',
		sourceDefinition: '논문에서, 분석 결과가 뒷받침하는 내용을 제시하는 표현.',
		targetDefinition:
			'In academic writing, an expression for introducing what an analysis has shown.',
		examples: [
			[
				'{{---}} 두 집단 모두 실험 뒤에 점수가 높아졌다.',
				'Across both measures, {{---}} both groups scored higher after the experiment.'
			],
			[
				'{{---}} 통근 시간은 거리뿐만 아니라 교통수단에도 영향을 받는다.',
				'Overall, {{---}} commuting time depends on the mode of transport as well as distance.'
			]
		]
	},
	{
		sourceText: '본 연구에서',
		targetText: 'in the present study',
		partOfSpeech: 'adverb',
		difficulty: 3.9,
		pronunciation: '인 더 프레전트 스터디',
		sourceDefinition: '논문에서, 필자가 지금 보고하는 연구를 가리키는 표현.',
		targetDefinition:
			'In academic writing, an expression referring to the research reported in the current paper.',
		examples: [
			[
				'{{---}} 참가자 120명의 응답을 비교했다.',
				'We compared the responses of 120 participants {{---}}.'
			],
			[
				'{{---}} 사용한 자료는 두 도시에서 수집했다.',
				'The data used {{---}} were collected in two cities.'
			]
		]
	},
	{
		sourceText: '근거하여',
		targetText: 'on the basis of',
		partOfSpeech: 'adverb',
		difficulty: 4.8,
		pronunciation: '온 더 베이시스 오브',
		sourceDefinition: '논문에서, 선택이나 판단에 사용한 근거를 소개하는 표현.',
		targetDefinition:
			'In academic writing, an expression introducing the evidence or criterion used to make a decision.',
		examples: [
			[
				'사전 평가 점수에 {{---}} 참가자를 선발했다.',
				'We selected participants {{---}} their pretest scores.'
			],
			[
				'새 데이터의 예측 오차에 {{---}} 두 모형을 비교했다.',
				'We compared the two models {{---}} their prediction errors on new data.'
			]
		]
	},
	{
		sourceText: '우리가 아는 한',
		targetText: 'to the best of our knowledge',
		partOfSpeech: 'adverb',
		difficulty: 5.1,
		pronunciation: '투 더 베스트 오브 아워 날리지',
		sourceDefinition: '논문에서, 필자가 확인한 지식이나 문헌의 범위 안에서 주장할 때 쓰는 표현.',
		targetDefinition:
			'In academic writing, a qualification that limits a claim to what the authors know or have found in the literature.',
		examples: [
			[
				'{{---}} 이 자료를 공개한 선행 연구는 없다.',
				'No prior study, {{---}}, has made these data public.'
			],
			[
				'{{---}} 이 방법을 두 언어에 함께 적용한 첫 사례다.',
				'This is the first application of the method to both languages, {{---}}.'
			]
		]
	},
	{
		sourceText: '후속 연락',
		targetText: 'follow up on',
		partOfSpeech: 'verb',
		difficulty: 4.1,
		pronunciation: '팔로 업 온',
		sourceDefinition: '업무에서, 앞서 보낸 요청이나 진행 중인 건을 확인하기 위해 다시 연락하다.',
		targetDefinition:
			'To contact a client or colleague again to check progress on an earlier request or matter.',
		examples: [
			[
				'어제 보낸 견적 요청에 관해 {{---}}을 하려고 전화드렸습니다.',
				'I’m calling to {{---}} the request for a quote I sent yesterday.'
			],
			[
				'내일 고객의 문의 건과 관련해 {{---}}을 하겠습니다.',
				'I’ll {{---}} the client’s inquiry tomorrow.'
			]
		]
	},
	{
		sourceText: '진행 상황을 계속 알려 주세요',
		targetText: 'keep me posted',
		partOfSpeech: 'verb',
		difficulty: 4.3,
		pronunciation: '킵 미 포스티드',
		sourceDefinition: '업무에서, 일이 진행되거나 새 소식이 생길 때마다 알려 달라는 말.',
		targetDefinition:
			'A request to a colleague or business contact to keep sending updates as the situation changes.',
		examples: [
			['고객 답변이 오면 {{---}}.', 'Please {{---}} on the client’s response.'],
			['일정이 바뀌는 동안 {{---}}.', 'As the schedule changes, please {{---}}.']
		]
	},
	{
		sourceText: '마감 지키기',
		targetText: 'meet a deadline',
		partOfSpeech: 'verb',
		difficulty: 4.4,
		pronunciation: '밋 어 데드라인',
		sourceDefinition: '업무에서, 과제나 일을 정해진 마감 때까지 끝내다.',
		targetDefinition: 'To finish a workplace task by the agreed closing time or date.',
		examples: [
			[
				'이번 주 {{---}}를 위해 작업 일정을 조정했다.',
				'We rearranged the work schedule to {{---}} this week.'
			],
			[
				'{{---}}가 어렵다면 미리 팀에 알려 주세요.',
				'If you cannot {{---}}, let the team know in advance.'
			]
		]
	},
	{
		sourceText: '품절된',
		targetText: 'out of stock',
		partOfSpeech: 'adjective',
		difficulty: 3.8,
		pronunciation: '아웃 오브 스탁',
		sourceDefinition: '상거래에서, 재고가 소진되어 고객에게 판매할 수 없는 상태인.',
		targetDefinition:
			'Unavailable for customers to buy because the retailer has no inventory left.',
		examples: [
			[
				'판매처에서는 {{---}} 제품의 재입고 날짜를 안내했다.',
				'The retailer provided the restock date for the product that was {{---}}.'
			],
			[
				'{{---}} 제품은 온라인 목록에서 따로 표시된다.',
				'Products that are {{---}} are marked separately in the online catalog.'
			]
		]
	},
	{
		sourceText: '수신 확인',
		targetText: 'confirm receipt',
		partOfSpeech: 'verb',
		difficulty: 4.8,
		pronunciation: '컨펌 리싯',
		sourceDefinition: '업무에서, 보낸 사람에게 서류나 메시지가 잘 도착했다고 알려 주다.',
		targetDefinition:
			'To tell a company or business sender that a document, package, or message has arrived.',
		examples: [
			[
				'계약서를 받으시면 {{---}}을 해 주시겠어요?',
				'Could you {{---}} of the contract when it arrives?'
			],
			[
				'첨부 파일을 확인한 뒤 {{---}}을 부탁드립니다.',
				'Please {{---}} after checking the attachment.'
			]
		]
	}
];
