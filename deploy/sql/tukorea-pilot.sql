BEGIN;
SELECT pg_advisory_xact_lock(3042025);
SELECT pg_advisory_xact_lock(3042026);

DO $$
DECLARE
  pilot_school uuid;
  pilot_term uuid;
BEGIN
  IF right(current_database(), 5) IN ('_demo', '_test')
     OR EXISTS (SELECT 1 FROM schools)
     OR EXISTS (SELECT 1 FROM app_settings) THEN
    RAISE EXCEPTION 'The pilot requires an empty deployment database.';
  END IF;

  INSERT INTO schools (name, timezone)
  VALUES ('한국공학대학교', 'Asia/Seoul') RETURNING id INTO pilot_school;
  INSERT INTO school_domains (domain, school_id) VALUES ('tukorea.ac.kr', pilot_school);
  INSERT INTO terms (school_id, name, starts_on, ends_on)
  VALUES (pilot_school, '2026학년도 2학기', '2026-09-01', '2026-12-22')
  RETURNING id INTO pilot_term;

  INSERT INTO term_slots (term_id, slot_code, starts_at, ends_at)
  SELECT pilot_term, weekday * 100 + period, starts_at::time, ends_at::time
  FROM generate_series(1, 5) AS weekdays(weekday)
  CROSS JOIN (VALUES
    (1,  '09:30', '10:20'), (2,  '10:30', '11:20'),
    (3,  '11:30', '12:20'), (4,  '12:30', '13:20'),
    (5,  '13:30', '14:20'), (6,  '14:30', '15:20'),
    (7,  '15:30', '16:20'), (8,  '16:30', '17:20'),
    (9,  '17:25', '18:15'), (10, '18:15', '19:05'),
    (11, '19:05', '19:55'), (12, '20:00', '20:50'),
    (13, '20:50', '21:40'), (14, '21:40', '22:30')
  ) AS periods(period, starts_at, ends_at);

  INSERT INTO places (school_id, name) VALUES
    (pilot_school, '기술혁신파크(TIP)'),
    (pilot_school, '중앙도서관'),
    (pilot_school, '공학관 E동');

  -- The operator adds verified contact, processor, and mail route details before opening registration.
  INSERT INTO app_settings (
    id, school_id, current_term_id, service_ends_on, privacy_version, privacy_notice
  ) VALUES (
    1, pilot_school, pilot_term, '2026-12-28', 'tukorea-pilot-v1',
    jsonb_build_object(
      'items', '학교 이메일, 계정 ID와 유형을 필수로 처리합니다. 프로필과 모임 활동에서 처리하는 항목은 수집·목적·보관·삭제 표에 안내합니다.',
      'purposes', '학교 이메일 인증, 접근 권한 관리, 모임 개설·참여·시간 조율, 주관 모임 서류 제출, 서비스 안전과 운영에 필요한 범위에서 처리합니다.',
      'retention', '정보별 보유기간은 수집·목적·보관·삭제 표를 따릅니다. 보유기간이 끝난 원본은 조회에서 제외하고 일일 삭제 작업으로 파기합니다.',
      'cookies', '로그인 상태 유지와 요청 위조 방지에 필요한 쿠키를 사용합니다. 브라우저에서 쿠키를 거부하거나 삭제하면 로그인이 제한되거나 세션이 종료될 수 있습니다.',
      'deletionInstructions', '프로필에서 선택 정보를 확인·정정·삭제하고 탈퇴할 수 있습니다. 열람·정정·삭제·처리정지 요청은 공개된 개인정보 책임자 연락처로 접수하며, 본인 확인 후 처리 결과를 안내합니다.'
    )
  );
END;
$$;

COMMIT;
