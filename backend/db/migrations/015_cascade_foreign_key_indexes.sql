-- 계정이나 모임을 삭제할 때 함께 지울 행을 전체 탐색 없이 찾는다.
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX meetings_host ON meetings(host_id);
CREATE INDEX comments_author ON comments(author_id);
CREATE INDEX proposal_acceptances_user ON proposal_acceptances(user_id);
CREATE INDEX reports_reporter ON reports(reporter_id);
CREATE INDEX reports_target_user ON reports(target_user_id);
CREATE INDEX reports_target_meeting ON reports(target_meeting_id);
CREATE INDEX hosted_meeting_host ON hosted_meetings(host_id,created_at DESC,id DESC);
