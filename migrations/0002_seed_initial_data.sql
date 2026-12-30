-- Initial curated public court materials (edition 2026-11-06.1)
-- Unifies the judge entry and topic entry on the same Supreme Court Grand Bench cases.

INSERT OR IGNORE INTO judges (id, name, reading, court_name, bio, created_at) VALUES
  ('uga-katsuya', '宇賀 克也', 'うが かつや', '最高裁判所', '行政法学者出身。公開資料の対象となった3件の大法廷判断で、補足意見や反対意見を複数執筆しています。', '2026-11-06T00:00:00.000Z'),
  ('tokura-saburo', '戸倉 三郎', 'とくら さぶろう', '最高裁判所', '裁判官出身（第20代最高裁判所長官）。公開資料の3件ではいずれも法廷意見（多数意見）に賛同しています。', '2026-11-06T00:00:00.000Z'),
  ('miura-mamoru', '三浦 守', 'みうら まもる', '最高裁判所', '検察官出身。夫婦同氏決定では違憲と述べつつ結論に賛同する意見、性別取扱変更決定では外観要件も違憲とする反対意見を執筆しています。', '2026-11-06T00:00:00.000Z');

INSERT OR IGNORE INTO cases (
  id, title, question, summary, decision_date, case_number, court_name,
  conclusion, conclusion_page_start, conclusion_page_end,
  pdf_url, detail_url, edition, status, created_at
) VALUES
  (
    'gender-recognition-2023',
    '性別の変更と、手術を受けない自由',
    '法的な性別を変えるために、身体への手術を求めてよい？',
    '性同一性障害特例法第3条第1項第4号（生殖能力要件）および第5号（外観要件）と、日本国憲法第13条の身体への侵襲を受けない自由の関係が争われた大法廷決定です。',
    '2023-10-25',
    '令和2年（ク）第993号',
    '最高裁判所大法廷',
    '性同一性障害特例法第3条第1項第4号（生殖能力を失うことを求める要件）は日本国憲法第13条に違反し無効と判断。外観に関する第5号の審理のため高裁へ差し戻しました。',
    9, 10,
    'https://www.courts.go.jp/assets/hanrei/hanrei-pdf-92527.pdf',
    'https://www.courts.go.jp/hanrei/92527/detail2/index.html',
    '2026-11-06.1', 'ready', '2026-11-06T00:00:00.000Z'
  ),
  (
    'overseas-review-2022',
    '海外で暮らす人の、国民審査への参加',
    '海外に住んでいると、裁判官を審査する機会を持てない？',
    '最高裁判所裁判官国民審査法が在外国民の審査権行使を認めていないことの合憲性と、日本国憲法第15条・第79条の参政権保障、国家賠償法第1条に基づく賠償責任が争われた大法廷判決です。',
    '2022-05-25',
    '令和2年（行ツ）第255号ほか',
    '最高裁判所大法廷',
    '最高裁判所裁判官国民審査法が在外国民の審査権行使を認めないことは日本国憲法第15条第1項・第79条第2項等に違反すると判断。次回審査での違法確認と国家賠償法第1条による賠償を認めました。',
    3, 14,
    'https://www.courts.go.jp/assets/hanrei/hanrei-pdf-91190.pdf',
    'https://www.courts.go.jp/hanrei/91190/detail2/index.html',
    '2026-11-06.1', 'ready', '2026-11-06T00:00:00.000Z'
  ),
  (
    'married-surnames-2021',
    '結婚するときの、ふたりの氏',
    'それぞれの氏のままで出した婚姻届を、受理すべき？',
    '夫婦同氏を定める民法第750条および戸籍法第74条が、日本国憲法第24条（婚姻の自由・両性の平等）に適合するかが争われた大法廷決定です。',
    '2021-06-23',
    '令和2年（ク）第102号',
    '最高裁判所大法廷',
    '夫婦同氏を定める民法第750条および戸籍法第74条の規定は日本国憲法第24条に違反しないと判断し、婚姻届の不受理を争った抗告を棄却しました。',
    1, 2,
    'https://www.courts.go.jp/assets/hanrei/hanrei-pdf-90412.pdf',
    'https://www.courts.go.jp/hanrei/90412/detail2/index.html',
    '2026-11-06.1', 'ready', '2026-11-06T00:00:00.000Z'
  );

INSERT OR IGNORE INTO topics (id, label) VALUES
  ('body-and-rights', '身体と権利'),
  ('constitution', '憲法'),
  ('judicial-review', '国民審査'),
  ('voting-rights', '選挙・参政権'),
  ('marriage', '結婚'),
  ('family', '家族');

INSERT OR IGNORE INTO case_topics (case_id, topic_id) VALUES
  ('gender-recognition-2023', 'body-and-rights'),
  ('gender-recognition-2023', 'constitution'),
  ('overseas-review-2022', 'judicial-review'),
  ('overseas-review-2022', 'voting-rights'),
  ('overseas-review-2022', 'constitution'),
  ('married-surnames-2021', 'marriage'),
  ('married-surnames-2021', 'family'),
  ('married-surnames-2021', 'constitution');

INSERT OR IGNORE INTO judge_case_opinions (judge_id, case_id, opinion_kind, summary, page_start, page_end) VALUES
  ('uga-katsuya', 'gender-recognition-2023', 'dissenting', '性同一性障害特例法第3条第1項第4号（生殖能力要件）の違憲判断には賛同。外観の要件（第5号）も日本国憲法第13条に違反するとし、差戻しをせず性別変更を認めるべきとしました。', 31, 36),
  ('tokura-saburo', 'gender-recognition-2023', 'majority', '第4号の違憲判断と高裁への差戻しに賛同。戸倉裁判官の個別意見の記載はありません。', 9, 10),
  ('miura-mamoru', 'gender-recognition-2023', 'dissenting', '生殖能力の要件の違憲判断には賛同。外観の要件（第5号）も違憲とし、その場で性別変更を認めるべきとしました。', 10, 11),

  ('uga-katsuya', 'overseas-review-2022', 'concurring', '全員一致の結論に賛同し、日本国憲法第79条の国民審査への参加を参政権として捉え、在外国民の機会保障と国家賠償法第1条の適用について補足しました。', 14, 18),
  ('tokura-saburo', 'overseas-review-2022', 'majority', '全員一致の法廷意見に賛同。戸倉裁判官の個別意見の記載はありません。', 14, 18),
  ('miura-mamoru', 'overseas-review-2022', 'majority', '全員一致の法廷意見に賛同。三浦裁判官の個別意見の記載はありません。', 14, 18),

  ('uga-katsuya', 'married-surnames-2021', 'dissenting', '宮崎裕子裁判官との共同反対意見。民法第750条の規定は日本国憲法第24条に違反するとし、婚姻届の受理を命ずるべきとしました。', 17, 18),
  ('tokura-saburo', 'married-surnames-2021', 'majority', '民法第750条を合憲とする多数意見に賛同。戸倉裁判官の個別意見の記載はありません。', 1, 2),
  ('miura-mamoru', 'married-surnames-2021', 'opinion', '別氏の選択肢がないことは日本国憲法第24条に違反すると考えつつ、必要な立法がない以上は戸籍法第74条のもとで届出を受理できず、抗告棄却の結論には賛同しました。', 7, 17);

INSERT OR IGNORE INTO case_passages (id, case_id, passage_key, page, content) VALUES
  ('gender-recognition-2023:p1-1', 'gender-recognition-2023', 'p1-1', 1, '申立人は、性同一性障害者の性別の取扱いの特例に関する法律（性同一性障害特例法）第3条第1項に基づき性別の取扱いの変更の審判を申し立てたが、同項第4号（生殖腺がないこと又は生殖腺の機能を永続的に欠く状態にあること）の要件を満たしていないことが争点となった。'),
  ('gender-recognition-2023:p5-1', 'gender-recognition-2023', 'p5-1', 5, '自己の意思に反して身体への侵襲を受けない自由は、人格的生存に関わる重要な権利として、日本国憲法第13条によって保障されている。生殖能力要件を満たすためには多くの場合、医学的に必ずしも必要のない生殖腺除去手術を受けることを余儀なくされる。'),
  ('gender-recognition-2023:p9-1', 'gender-recognition-2023', 'p9-1', 9, '法廷意見は、医療の進展や社会状況の変化を踏まえると、第4号の規定が課す制約は必要かつ合理的なものとはいえず、現時点において日本国憲法第13条に違反し無効であると判断した。一方で、第5号（外観要件）についてはさらに審理を尽くさせるため、原決定を取り消し高裁へ差し戻した。'),
  ('gender-recognition-2023:p10-1', 'gender-recognition-2023', 'p10-1', 10, '三浦守裁判官は反対意見で、第4号だけでなく第5号（外観要件）についても違憲であり、差戻しをせずに最高裁で性別の取扱いの変更を認めるべきであると述べた。'),
  ('gender-recognition-2023:p31-1', 'gender-recognition-2023', 'p31-1', 31, '宇賀克也裁判官は反対意見で、第5号（外観要件）も身体への侵襲を伴う手術を事実上強制する点において日本国憲法第13条に違反し、速やかに申立人の性別変更を認める自判を行うべきであると論じた。'),

  ('overseas-review-2022:p3-1', 'overseas-review-2022', 'p3-1', 3, '海外に居住する日本国民（在外国民）は、国政選挙には在外選挙制度を通じて投票できる一方、最高裁判所裁判官国民審査法には在外国民が審査権を行使するための規定がなく、国民審査に投票できない状態が続いていた。'),
  ('overseas-review-2022:p8-1', 'overseas-review-2022', 'p8-1', 8, '法廷意見は、日本国憲法第15条第1項および第79条第2項・第3項が保障する国民審査権は、主権者である国民が最高裁判所裁判官を罷免する重要な権利であり、在外国民にも原則として等しく保障されるとした。'),
  ('overseas-review-2022:p13-1', 'overseas-review-2022', 'p13-1', 13, '情報通信技術の発達等を踏まえれば、在外国民の審査権行使を全く認めないことにはやむを得ない事由がなく違憲であると判示。次回の国民審査で投票できない地位にあることの違法確認と、立法不作為を理由とする国家賠償法第1条第1項に基づく賠償請求を認容した。'),
  ('overseas-review-2022:p14-1', 'overseas-review-2022', 'p14-1', 14, '宇賀克也裁判官は補足意見で、国民審査権を憲法上の重要な参政権として位置づけ、国会による制度整備の遅れと司法による救済の意義について詳述した。'),

  ('married-surnames-2021:p1-1', 'married-surnames-2021', 'p1-1', 1, '事実婚の当事者らが、婚姻後もそれぞれの氏を称する旨を記載した婚姻届を提出したところ、民法第750条および戸籍法第74条に適合しないとして不受理とされたため、その処分の取消しと受理を求めて家事審判・抗告を申し立てた。'),
  ('married-surnames-2021:p2-1', 'married-surnames-2021', 'p2-1', 2, '多数意見は、平成27年（2015年）大法廷判決の判断枠組みを維持し、民法第750条が夫婦同氏を定めること自体は日本国憲法第24条に違反せず、選択的夫婦別氏制度の導入の是非は国会で論ぜられ判断されるべき事柄であるとして抗告を棄却した。'),
  ('married-surnames-2021:p7-1', 'married-surnames-2021', 'p7-1', 7, '三浦守裁判官は意見の中で、改氏に伴う不利益の偏りや社会意識の変化を重視し、夫婦同氏を強制し別氏の選択肢を設けない現行制度は日本国憲法第24条に違反すると評価した。ただし、別氏婚姻を成立させる法制度がない以上、裁判所が直ちに婚姻届の受理を命じることはできないとして棄却の結論には賛同した。'),
  ('married-surnames-2021:p17-1', 'married-surnames-2021', 'p17-1', 17, '宮崎裕子裁判官・宇賀克也裁判官は共同反対意見で、婚姻の際に氏の変更を強制されない自由は人格権の一内容であり、民法第750条および戸籍法第74条は日本国憲法第24条に違反し無効であるから、不受理処分を取り消し婚姻届の受理を命じるべきであると主張した。');
