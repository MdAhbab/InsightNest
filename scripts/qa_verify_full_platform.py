#!/usr/bin/env python3
"""
InsightNest Live Full-Platform End-to-End QA Verification Runner.

Pure Python 3 standard library runner (urllib.request) executing 34 live
cross-stack assertions against the Spring Boot + MySQL 8.0 API:

  python scripts/qa_verify_full_platform.py --base-url http://localhost:8080/api/v1

Covers:
  1. Global 16-region Academic Atlas counts & field completeness
     (universities >= 100 with departments, programs >= 200 with applicationProcedure,
      scholarships >= 100 with applicationProcedure, faculty >= 30, venues >= 50,
      plus Hybrid Vector + BM25 RRF discovery search)
  2. 10 Passwordless Named Showcase Personas across 5 stakeholder roles
     (GET /auth/personas == 10 + POST /auth/persona-login for Nusrat, Prof. Farhan,
      Prof. Lukas Meier, Arif Hossain, and Admin + 403 non-showcase email guard)
  3. Strict Faculty-Private Priority Inbox Isolation
     (Prof. Farhan sees Nusrat priorityQualified == true pinned #1 above newer regular
      threads + owned join requests; Nusrat Learner receives facultyPriority == null;
      Prof. Lukas Meier receives 403 on Farhan's thread and 0 priority leaks)
  4. Copyright Protection & AI Paper Review Judge
     (GET /faculty/{id} redacts contentText for students while sharing doi + summary +
      sectionOutline; student GET /faculty/materials/{id}/download -> 403;
      POST /faculty/materials/{id}/verify-review rejects abstract copy-paste and
      verifies substantive methodological critique)
  5. MySQL 256d Vector Store + 4 Classical ML Models
     (/ml/vector-status, /ml/clusters, /ml/similar/PROGRAM/{id},
      /ml/admission-readiness Free lock vs Pro Arif What-If delta, /ml/classify-text)
  6. Subscriptions & 6 Embedded Agentic Workflows + Core Cross-Stack Contracts
     (/subscriptions/me Free vs Pro PPP, /ai-workflows/paper-synthesis,
      correspondence-copilot, application-critic, grant-diligence, forum-grounding,
      rebuttal-matrix, plus /faqs, /contact, /saved-items, /agent/counsellor, /agent/digest)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple


DEFAULT_BASE_URL = "http://localhost:8080/api/v1"
EXPECTED_ROLES = {"LEARNER", "FACULTY", "UNIVERSITY_REP", "FUNDER", "ADMIN"}

PERSONA_NUSRAT = "nusrat.jahan@insightnest.com"
PERSONA_FARHAN = "farhan.rahman@insightnest.com"
PERSONA_LUKAS = "lukas.meier@ethz.ch"
PERSONA_ARIF = "arif.hossain@du.ac.bd"
PERSONA_ADMIN = "admin@insightnest.com"


@dataclass
class HttpResult:
    status: int
    headers: Dict[str, str]
    body_text: str
    json_data: Any
    elapsed_ms: float


@dataclass
class AssertionRecord:
    index: int
    suite: str
    name: str
    passed: bool
    elapsed_ms: float
    detail: str


class QaAssertionFailure(Exception):
    """Raised when an end-to-end QA assertion fails."""


class ApiClient:
    def __init__(self, base_url: str, timeout: float = 30.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def request(
        self,
        method: str,
        path: str,
        token: Optional[str] = None,
        payload: Any = None,
        expected_statuses: Optional[Tuple[int, ...]] = None,
    ) -> HttpResult:
        url = f"{self.base_url}{path if path.startswith('/') else '/' + path}"
        headers: Dict[str, str] = {
            "Accept": "application/json, application/octet-stream, */*",
            "User-Agent": "InsightNest-QA-Runner/1.0",
        }
        if token:
            headers["Authorization"] = f"Bearer {token}"

        data_bytes: Optional[bytes] = None
        if payload is not None:
            data_bytes = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json; charset=utf-8"

        req = urllib.request.Request(url=url, data=data_bytes, headers=headers, method=method.upper())
        started = time.perf_counter()
        status_code = 0
        resp_headers: Dict[str, str] = {}
        raw_bytes = b""

        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                status_code = resp.getcode()
                resp_headers = {k.lower(): v for k, v in resp.headers.items()}
                raw_bytes = resp.read()
        except urllib.error.HTTPError as exc:
            status_code = exc.code
            resp_headers = {k.lower(): v for k, v in (exc.headers.items() if exc.headers else [])}
            try:
                raw_bytes = exc.read()
            except Exception:
                raw_bytes = b""
        except urllib.error.URLError as exc:
            elapsed = (time.perf_counter() - started) * 1000.0
            raise QaAssertionFailure(
                f"{method.upper()} {url} failed to connect after {elapsed:.1f}ms: {exc.reason}"
            ) from exc
        except TimeoutError as exc:
            elapsed = (time.perf_counter() - started) * 1000.0
            raise QaAssertionFailure(
                f"{method.upper()} {url} timed out after {elapsed:.1f}ms"
            ) from exc

        elapsed_ms = (time.perf_counter() - started) * 1000.0
        body_text = raw_bytes.decode("utf-8", errors="replace")
        parsed_json: Any = None
        if body_text.strip():
            try:
                parsed_json = json.loads(body_text)
            except json.JSONDecodeError:
                parsed_json = None

        if expected_statuses is not None and status_code not in expected_statuses:
            snippet = body_text.strip().replace("\n", " ")[:240]
            raise QaAssertionFailure(
                f"{method.upper()} {path} returned HTTP {status_code}, expected {expected_statuses}. Body: {snippet}"
            )

        return HttpResult(
            status=status_code,
            headers=resp_headers,
            body_text=body_text,
            json_data=parsed_json,
            elapsed_ms=elapsed_ms,
        )


def require(condition: bool, message: str) -> None:
    if not condition:
        raise QaAssertionFailure(message)


class FullPlatformQaRunner:
    def __init__(self, client: ApiClient, fail_fast: bool = False) -> None:
        self.client = client
        self.fail_fast = fail_fast
        self.records: List[AssertionRecord] = []
        self.tokens: Dict[str, str] = {}
        self.users: Dict[str, Dict[str, Any]] = {}
        self.context: Dict[str, Any] = {}

    def check(self, suite: str, name: str, fn: Callable[[], str]) -> None:
        idx = len(self.records) + 1
        started = time.perf_counter()
        try:
            detail = fn()
            elapsed = (time.perf_counter() - started) * 1000.0
            rec = AssertionRecord(
                index=idx,
                suite=suite,
                name=name,
                passed=True,
                elapsed_ms=elapsed,
                detail=detail,
            )
            self.records.append(rec)
            print(f"[PASS] #{idx:02d} [{suite}] {name} ({elapsed:.0f} ms) -> {detail}")
        except Exception as exc:
            elapsed = (time.perf_counter() - started) * 1000.0
            detail = str(exc)
            rec = AssertionRecord(
                index=idx,
                suite=suite,
                name=name,
                passed=False,
                elapsed_ms=elapsed,
                detail=detail,
            )
            self.records.append(rec)
            print(f"[FAIL] #{idx:02d} [{suite}] {name} ({elapsed:.0f} ms) -> {detail}")
            if self.fail_fast:
                raise

    # ── Helper for persona authentication ────────────────────────────────────
    def _persona_login(self, email: str, expected_role: str) -> str:
        res = self.client.request(
            "POST",
            "/auth/persona-login",
            payload={"email": email},
            expected_statuses=(200,),
        )
        body = res.json_data
        require(isinstance(body, dict), "AuthResponse must be a JSON object")
        access = body.get("accessToken")
        refresh = body.get("refreshToken")
        user = body.get("user")
        require(isinstance(access, str) and len(access) > 20, "Missing JWT accessToken")
        require(isinstance(refresh, str) and len(refresh) > 10, "Missing refreshToken")
        require(isinstance(user, dict), "Missing user object in AuthResponse")
        roles = user.get("roles") or []
        require(
            expected_role in roles,
            f"Expected role {expected_role} in {email} roles, got {roles}",
        )
        self.tokens[email] = access
        self.users[email] = user
        return f"uid={user.get('id')} name={user.get('fullName')} roles={roles}"

    def run_all(self) -> bool:
        self._run_suite_atlas()
        self._run_suite_personas()
        self._run_suite_priority_isolation()
        self._run_suite_copyright_and_judge()
        self._run_suite_vector_and_ml()
        self._run_suite_subscriptions_and_agents()
        return all(r.passed for r in self.records)

    # ── Suite 1: Global 16-Region Academic Atlas ─────────────────────────────
    def _run_suite_atlas(self) -> None:
        suite = "Atlas"

        def a1_universities() -> str:
            res = self.client.request(
                "GET", "/universities?page=0&size=100", expected_statuses=(200,)
            )
            data = res.json_data
            require(isinstance(data, dict), "Expected PageResponse for /universities")
            total = int(data.get("totalElements") or (data.get("page") or {}).get("totalElements") or 0)
            content = data.get("content") or []
            require(total >= 100, f"Expected universities >= 100, got {total}")
            require(len(content) > 0, "Expected non-empty university page content")
            with_depts = [
                u for u in content if isinstance(u.get("departments"), list) and len(u["departments"]) > 0
            ]
            require(
                len(with_depts) >= min(25, len(content)),
                f"Expected universities to populate departments[], found {len(with_depts)}/{len(content)}",
            )
            countries = {u.get("country") for u in content if u.get("country")}
            require(len(countries) >= 8, f"Expected broad multi-country coverage, got {len(countries)} countries")
            self.context["sample_university_id"] = content[0]["id"]
            return f"total={total}, countries_in_page={len(countries)}, with_departments={len(with_depts)}/{len(content)}"

        def a2_programs() -> str:
            res = self.client.request(
                "GET", "/programs?page=0&size=100", expected_statuses=(200,)
            )
            data = res.json_data
            require(isinstance(data, dict), "Expected PageResponse for /programs")
            total = int(data.get("totalElements") or (data.get("page") or {}).get("totalElements") or 0)
            content = data.get("content") or []
            require(total >= 200, f"Expected programs >= 200, got {total}")
            require(len(content) > 0, "Expected non-empty program page content")
            with_proc = [
                p for p in content if isinstance(p.get("applicationProcedure"), str) and p["applicationProcedure"].strip()
            ]
            require(
                len(with_proc) >= min(40, len(content)),
                f"Expected programs to populate applicationProcedure, found {len(with_proc)}/{len(content)}",
            )
            phd_candidates = [
                p for p in content if "phd" in str(p.get("type") or "").lower() or "phd" in str(p.get("name") or "").lower()
            ]
            chosen = phd_candidates[0] if phd_candidates else content[0]
            self.context["sample_program_id"] = chosen["id"]
            return f"total={total}, with_applicationProcedure={len(with_proc)}/{len(content)}, target_program_id={chosen['id']}"

        def a3_scholarships() -> str:
            res = self.client.request(
                "GET", "/scholarships?page=0&size=100", expected_statuses=(200,)
            )
            data = res.json_data
            require(isinstance(data, dict), "Expected PageResponse for /scholarships")
            total = int(data.get("totalElements") or (data.get("page") or {}).get("totalElements") or 0)
            content = data.get("content") or []
            require(total >= 100, f"Expected scholarships >= 100, got {total}")
            require(len(content) > 0, "Expected non-empty scholarship page content")
            with_proc = [
                s for s in content if isinstance(s.get("applicationProcedure"), str) and s["applicationProcedure"].strip()
            ]
            require(
                len(with_proc) >= min(40, len(content)),
                f"Expected scholarships to populate applicationProcedure, found {len(with_proc)}/{len(content)}",
            )
            self.context["sample_scholarship_id"] = content[0]["id"]
            return f"total={total}, with_applicationProcedure={len(with_proc)}/{len(content)}"

        def a4_faculty() -> str:
            res = self.client.request("GET", "/faculty", expected_statuses=(200,))
            items = res.json_data
            require(isinstance(items, list), "Expected list from GET /faculty")
            require(len(items) >= 30, f"Expected faculty >= 30, got {len(items)}")
            farhan = next(
                (f for f in items if "farhan rahman" in str(f.get("fullName") or "").lower()),
                None,
            )
            lukas = next(
                (f for f in items if "lukas meier" in str(f.get("fullName") or "").lower()),
                None,
            )
            require(farhan is not None, "Prof. Dr. Farhan Rahman must be listed in GET /faculty")
            require(lukas is not None, "Prof. Dr. Lukas Meier must be listed in GET /faculty")
            self.context["farhan_user_id"] = farhan["userId"]
            self.context["lukas_user_id"] = lukas["userId"]
            return f"total={len(items)}, farhanId={farhan['userId']}, lukasId={lukas['userId']}"

        def a5_venues() -> str:
            res = self.client.request("GET", "/publishing/venues", expected_statuses=(200,))
            venues = res.json_data
            require(isinstance(venues, list), "Expected list from GET /publishing/venues")
            require(
                len(venues) >= 50,
                f"Expected venues >= 50 across PublishingDataSeeder + GlobalAtlas, got {len(venues)}",
            )
            types = {v.get("venueType") for v in venues if v.get("venueType")}
            require(
                "JOURNAL" in types and "CONFERENCE" in types,
                f"Expected both JOURNAL and CONFERENCE venues, got {types}",
            )
            self.context["sample_venue_id"] = venues[0]["id"]
            return f"total={len(venues)}, types={sorted(types)}"

        def a6_hybrid_discovery() -> str:
            res = self.client.request(
                "GET",
                "/discovery/search?q=hydrological+machine+learning&limit=10",
                expected_statuses=(200,),
            )
            data = res.json_data
            require(isinstance(data, dict), "Expected DiscoverySearchResponseDto object")
            engine = str(data.get("engine") or "")
            results = data.get("results") or []
            require(len(results) > 0, "Expected non-empty hybrid discovery search results")
            require(
                "vector" in engine.lower() or "rrf" in engine.lower() or "bm25" in engine.lower(),
                f"Expected hybrid Vector/BM25/RRF engine label, got '{engine}'",
            )
            return f"engine='{engine}', totalResults={data.get('totalResults')}, top='{results[0].get('title')}'"

        self.check(suite, "Global Atlas universities >= 100 with departments", a1_universities)
        self.check(suite, "Global Atlas programmes >= 200 with applicationProcedure", a2_programs)
        self.check(suite, "Global Atlas scholarships >= 100 with applicationProcedure", a3_scholarships)
        self.check(suite, "Global Atlas faculty directory >= 30 with showcase PIs", a4_faculty)
        self.check(suite, "Global Atlas academic venues >= 50 (Journals & Conferences)", a5_venues)
        self.check(suite, "Hybrid 256d Vector + BM25 RRF discovery search", a6_hybrid_discovery)

    # ── Suite 2: 10 Passwordless Named Personas & Showcase Guard ─────────────
    def _run_suite_personas(self) -> None:
        suite = "Personas"

        def b1_list_personas() -> str:
            res = self.client.request("GET", "/auth/personas", expected_statuses=(200,))
            personas = res.json_data
            require(isinstance(personas, list), "GET /auth/personas must return a JSON list")
            require(len(personas) == 10, f"Expected exactly 10 showcase personas, got {len(personas)}")
            roles = {str(p.get("role") or "") for p in personas}
            require(
                roles == EXPECTED_ROLES,
                f"Expected 5 canonical roles {sorted(EXPECTED_ROLES)}, got {sorted(roles)}",
            )
            emails = {str(p.get("email") or "").lower() for p in personas}
            for req_email in (PERSONA_NUSRAT, PERSONA_FARHAN, PERSONA_LUKAS, PERSONA_ARIF, PERSONA_ADMIN):
                require(req_email in emails, f"Missing required persona {req_email} in /auth/personas")
            return f"count={len(personas)}, roles={sorted(roles)}"

        def b7_reject_arbitrary_email() -> str:
            res = self.client.request(
                "POST",
                "/auth/persona-login",
                payload={"email": "intruder.nonshowcase@evil.example"},
                expected_statuses=(403,),
            )
            return f"HTTP {res.status} rejected non-showcase email cleanly"

        self.check(suite, "GET /auth/personas == 10 across all 5 stakeholder roles", b1_list_personas)
        self.check(
            suite,
            f"POST /auth/persona-login ({PERSONA_NUSRAT} -> LEARNER)",
            lambda: self._persona_login(PERSONA_NUSRAT, "LEARNER"),
        )
        self.check(
            suite,
            f"POST /auth/persona-login ({PERSONA_FARHAN} -> FACULTY)",
            lambda: self._persona_login(PERSONA_FARHAN, "FACULTY"),
        )
        self.check(
            suite,
            f"POST /auth/persona-login ({PERSONA_LUKAS} -> FACULTY)",
            lambda: self._persona_login(PERSONA_LUKAS, "FACULTY"),
        )
        self.check(
            suite,
            f"POST /auth/persona-login ({PERSONA_ARIF} -> LEARNER)",
            lambda: self._persona_login(PERSONA_ARIF, "LEARNER"),
        )
        self.check(
            suite,
            f"POST /auth/persona-login ({PERSONA_ADMIN} -> ADMIN)",
            lambda: self._persona_login(PERSONA_ADMIN, "ADMIN"),
        )
        self.check(
            suite,
            "POST /auth/persona-login rejects arbitrary non-showcase email with 403",
            b7_reject_arbitrary_email,
        )

    # ── Suite 3: Strict Faculty-Private Priority Inbox Isolation ─────────────
    def _run_suite_priority_isolation(self) -> None:
        suite = "PriorityIsolation"

        def c1_farhan_priority_pinned_top() -> str:
            token = self.tokens.get(PERSONA_FARHAN)
            require(bool(token), "Missing Prof. Farhan JWT token")
            res = self.client.request(
                "GET", "/messages?page=0&size=20&filter=ALL", token=token, expected_statuses=(200,)
            )
            page = res.json_data
            require(isinstance(page, dict), "Expected PageResponse from GET /messages")
            threads = page.get("content") or []
            require(len(threads) >= 2, f"Expected >= 2 seeded threads for Prof. Farhan, got {len(threads)}")

            top = threads[0]
            fp_top = top.get("facultyPriority")
            require(isinstance(fp_top, dict), "Top thread for Prof. Farhan must include facultyPriority")
            require(
                fp_top.get("priorityQualified") is True,
                f"Expected #1 pinned thread to have priorityQualified == True, got {fp_top}",
            )
            require(
                (fp_top.get("vivaScore") or 0) >= 80,
                f"Expected Nusrat vivaScore >= 80 on #1 priority thread, got {fp_top.get('vivaScore')}",
            )

            second = threads[1]
            fp_second = second.get("facultyPriority")
            require(
                fp_second is None or fp_second.get("priorityQualified") is False,
                "Second thread (readings without Viva) must NOT have priorityQualified == True",
            )

            prio_res = self.client.request(
                "GET",
                "/messages?page=0&size=20&filter=PRIORITY",
                token=token,
                expected_statuses=(200,),
            )
            prio_threads = (prio_res.json_data or {}).get("content") or []
            require(len(prio_threads) >= 1, "filter=PRIORITY must return Prof. Farhan's priority thread")
            require(
                all((t.get("facultyPriority") or {}).get("priorityQualified") is True for t in prio_threads),
                "All threads in filter=PRIORITY must have priorityQualified == True",
            )

            self.context["farhan_priority_conv_id"] = top["id"]
            return (
                f"convId={top['id']} pinned #1 (priorityScore={fp_top.get('priorityScore')}, "
                f"vivaScore={fp_top.get('vivaScore')}), priorityFilterCount={len(prio_threads)}"
            )

        def c2_farhan_owned_join_requests() -> str:
            token = self.tokens.get(PERSONA_FARHAN)
            require(bool(token), "Missing Prof. Farhan JWT token")
            res = self.client.request(
                "GET", "/research/requests/owned", token=token, expected_statuses=(200,)
            )
            reqs = res.json_data
            require(isinstance(reqs, list) and len(reqs) >= 1, "Expected owned research join requests for Prof. Farhan")
            top_fp = reqs[0].get("facultyPriority")
            require(
                isinstance(top_fp, dict) and top_fp.get("priorityQualified") is True,
                f"Expected #1 owned join request to carry priorityQualified == True, got {top_fp}",
            )
            return f"ownedJoinRequests={len(reqs)}, #1 requester={reqs[0].get('requester', {}).get('fullName')}"

        def c3_learner_receives_null_priority() -> str:
            token = self.tokens.get(PERSONA_NUSRAT)
            require(bool(token), "Missing Nusrat JWT token")
            res = self.client.request(
                "GET", "/messages?page=0&size=20", token=token, expected_statuses=(200,)
            )
            threads = (res.json_data or {}).get("content") or []
            require(len(threads) >= 1, "Expected Nusrat to have >= 1 conversation")
            for conv in threads:
                require(
                    conv.get("facultyPriority") is None,
                    f"PRIVACY LEAK: Learner received non-null facultyPriority on conv {conv.get('id')}",
                )
                require(
                    conv.get("candidateReadiness") is None,
                    f"PRIVACY LEAK: Learner received non-null candidateReadiness on conv {conv.get('id')}",
                )

            conv_id = self.context.get("farhan_priority_conv_id") or threads[0]["id"]
            detail_res = self.client.request(
                "GET", f"/messages/{conv_id}", token=token, expected_statuses=(200,)
            )
            detail = detail_res.json_data or {}
            require(
                detail.get("facultyPriority") is None and detail.get("candidateReadiness") is None,
                "PRIVACY LEAK: GET /messages/{id} exposed facultyPriority/candidateReadiness to Learner",
            )
            return f"checked {len(threads)} list thread(s) + detail #{conv_id}: facultyPriority == null"

        def c4_peer_faculty_isolation() -> str:
            token = self.tokens.get(PERSONA_LUKAS)
            require(bool(token), "Missing Prof. Lukas Meier JWT token")
            farhan_conv_id = self.context.get("farhan_priority_conv_id")
            require(farhan_conv_id is not None, "Missing farhan_priority_conv_id from C1")

            # 1. Peer faculty attempting to open Farhan's priority thread gets 403 FORBIDDEN (no priority leak)
            self.client.request(
                "GET", f"/messages/{farhan_conv_id}", token=token, expected_statuses=(403,)
            )

            # 2. Peer faculty PRIORITY inbox filter is empty (Nusrat's viva with Farhan never bleeds into Lukas's lab)
            prio_res = self.client.request(
                "GET", "/messages?page=0&size=20&filter=PRIORITY", token=token, expected_statuses=(200,)
            )
            prio_list = (prio_res.json_data or {}).get("content") or []
            require(
                len(prio_list) == 0,
                f"Cross-faculty viva leak: Prof. Lukas saw {len(prio_list)} PRIORITY thread(s)",
            )

            # 3. In Prof. Lukas's ALL inbox, any non-candidate thread has facultyPriority == null, and any
            #    direct inquiry without a Lukas viva has badgeLabel == null, vivaScore == null, priorityQualified == False
            all_res = self.client.request(
                "GET", "/messages?page=0&size=20&filter=ALL", token=token, expected_statuses=(200,)
            )
            for conv in (all_res.json_data or {}).get("content") or []:
                fp = conv.get("facultyPriority")
                if fp is not None:
                    require(
                        fp.get("priorityQualified") is False
                        and fp.get("badgeLabel") is None
                        and fp.get("vivaScore") is None,
                        f"Cross-faculty priority leak in Prof. Lukas inbox: {fp}",
                    )
            return f"GET /messages/{farhan_conv_id} -> 403; Lukas PRIORITY inbox == 0; badgeLabel/vivaScore == null"

        def c5_public_profile_pii_hygiene() -> str:
            nusrat_id = (self.users.get(PERSONA_NUSRAT) or {}).get("id")
            require(nusrat_id is not None, "Missing Nusrat user id")
            res = self.client.request(
                "GET", f"/users/{nusrat_id}/public", expected_statuses=(200,)
            )
            raw = res.body_text
            for forbidden_key in ('"password"', '"email"', '"authorities"'):
                require(
                    forbidden_key not in raw,
                    f"Public profile response leaked {forbidden_key}",
                )
            return f"GET /users/{nusrat_id}/public clean (0 password/email/authorities fields)"

        self.check(suite, "Prof. Farhan inbox pins priorityQualified == true candidate #1", c1_farhan_priority_pinned_top)
        self.check(suite, "Prof. Farhan owned research join requests pin priority candidate #1", c2_farhan_owned_join_requests)
        self.check(suite, "Learner (Nusrat) receives facultyPriority == null on list & thread", c3_learner_receives_null_priority)
        self.check(suite, "Peer Faculty (Prof. Lukas) blocked (403) & isolated from Farhan priority", c4_peer_faculty_isolation)
        self.check(suite, "Public scholar profile omits password, email, and authorities", c5_public_profile_pii_hygiene)

    # ── Suite 4: Copyright Protection & AI Paper Review Judge ────────────────
    def _run_suite_copyright_and_judge(self) -> None:
        suite = "CopyrightAndJudge"

        def d1_hub_redacts_content_text_for_student() -> str:
            farhan_id = self.context.get("farhan_user_id") or (self.users.get(PERSONA_FARHAN) or {}).get("id")
            require(farhan_id is not None, "Missing Farhan faculty userId")
            nusrat_token = self.tokens.get(PERSONA_NUSRAT)
            farhan_token = self.tokens.get(PERSONA_FARHAN)

            student_res = self.client.request(
                "GET", f"/faculty/{farhan_id}", token=nusrat_token, expected_statuses=(200,)
            )
            hub = student_res.json_data or {}
            materials = hub.get("materials") or []
            require(len(materials) >= 1, "Expected Prof. Farhan to have >= 1 uploaded material")

            for mat in materials:
                require(
                    mat.get("contentText") == "",
                    f"COPYRIGHT LEAK: Student GET /faculty/{farhan_id} returned non-empty contentText on material {mat.get('id')}",
                )
                require(
                    isinstance(mat.get("doi"), str) and len(mat["doi"].strip()) >= 7,
                    f"Expected non-blank DOI on material {mat.get('id')}",
                )
                require(
                    isinstance(mat.get("summary"), str) and len(mat["summary"].strip()) >= 20,
                    f"Expected shared abstract summary on material {mat.get('id')}",
                )
                require(
                    isinstance(mat.get("sectionOutline"), list) and len(mat["sectionOutline"]) >= 2,
                    f"Expected parsed sectionOutline[] on material {mat.get('id')}",
                )

            self.context["farhan_material"] = materials[0]

            owner_res = self.client.request(
                "GET", f"/faculty/{farhan_id}", token=farhan_token, expected_statuses=(200,)
            )
            owner_mats = (owner_res.json_data or {}).get("materials") or []
            require(
                len(owner_mats) >= 1 and len(str(owner_mats[0].get("contentText") or "").strip()) > 40,
                "Owning professor should retain visibility of private contentText on their own hub",
            )

            self.context["farhan_private_snippet"] = str(owner_mats[0].get("contentText") or "")[:80]
            return (
                f"materials={len(materials)}, student contentText=='', "
                f"doi='{materials[0].get('doi')}', sections={len(materials[0].get('sectionOutline') or [])}"
            )

        def d2_student_download_forbidden() -> str:
            mat = self.context.get("farhan_material")
            require(isinstance(mat, dict) and mat.get("id") is not None, "Missing farhan_material from D1")
            mat_id = mat["id"]
            nusrat_token = self.tokens.get(PERSONA_NUSRAT)
            lukas_token = self.tokens.get(PERSONA_LUKAS)

            res_student = self.client.request(
                "GET",
                f"/faculty/materials/{mat_id}/download",
                token=nusrat_token,
                expected_statuses=(403,),
            )
            res_peer = self.client.request(
                "GET",
                f"/faculty/materials/{mat_id}/download",
                token=lukas_token,
                expected_statuses=(403,),
            )
            return f"materialId={mat_id}: student HTTP {res_student.status}, peer-faculty HTTP {res_peer.status}"

        def d3_judge_rejects_abstract_copy_paste() -> str:
            mat = self.context.get("farhan_material")
            require(isinstance(mat, dict) and mat.get("id") is not None, "Missing farhan_material from D1")
            mat_id = mat["id"]
            abstract_text = str(mat.get("summary") or "")
            copied_review = (
                f"{abstract_text} This study is very interesting for monsoon flood forecasting across delta basins."
            )
            res = self.client.request(
                "POST",
                f"/faculty/materials/{mat_id}/verify-review",
                token=self.tokens.get(PERSONA_NUSRAT),
                payload={"reviewText": copied_review},
                expected_statuses=(200,),
            )
            verdict = res.json_data or {}
            require(
                verdict.get("verified") is False,
                f"Abstract copy-paste must NOT be verified, got {verdict}",
            )
            require(
                verdict.get("abstractCopyPasteDetected") is True,
                f"Expected abstractCopyPasteDetected == True, got {verdict}",
            )
            return (
                f"verified={verdict.get('verified')}, "
                f"abstractCopyPasteDetected={verdict.get('abstractCopyPasteDetected')}, "
                f"score={verdict.get('comprehensionScore')}"
            )

        def d4_judge_verifies_methodological_review() -> str:
            mat = self.context.get("farhan_material")
            require(isinstance(mat, dict) and mat.get("id") is not None, "Missing farhan_material from D1")
            mat_id = mat["id"]
            substantive_review = (
                "In Section 2 Methodology, coupling differentiable Muskingum-Cunge hydrodynamic channel routing "
                "with CRPS-calibrated quantile gradient-boosted trees addresses rating-curve extrapolation failure "
                "under sediment scour. Section 3.1 enforces rolling flood-year forward-chaining validation splits "
                "to prevent temporal storm leakage, cutting 48-hour river-stage MAE by 53% at 98.4% telemetry uptime, "
                "while Section 5 highlights bridge-pier bank erosion and SAR cloud-cover assimilation during gauge dropout."
            )
            res = self.client.request(
                "POST",
                f"/faculty/materials/{mat_id}/verify-review",
                token=self.tokens.get(PERSONA_NUSRAT),
                payload={"reviewText": substantive_review},
                expected_statuses=(200,),
            )
            verdict = res.json_data or {}
            require(
                verdict.get("verified") is True,
                f"Substantive methodological review should be verified, got {verdict}",
            )
            require(
                verdict.get("abstractCopyPasteDetected") is False,
                f"Substantive review must have abstractCopyPasteDetected == False, got {verdict}",
            )
            score = int(verdict.get("comprehensionScore") or 0)
            require(score >= 55, f"Expected comprehensionScore >= 55, got {score}")
            return (
                f"verified=True, score={score}, provider='{verdict.get('providerUsed')}', "
                f"matchedSections={len(verdict.get('matchedSections') or [])}"
            )

        self.check(
            suite,
            "GET /faculty/{id} redacts contentText for students while sharing DOI, abstract & outline",
            d1_hub_redacts_content_text_for_student,
        )
        self.check(
            suite,
            "GET /faculty/materials/{id}/download returns 403 for students and peer faculty",
            d2_student_download_forbidden,
        )
        self.check(
            suite,
            "POST /faculty/materials/{id}/verify-review rejects verbatim abstract copy-paste",
            d3_judge_rejects_abstract_copy_paste,
        )
        self.check(
            suite,
            "POST /faculty/materials/{id}/verify-review verifies genuine methodological critique",
            d4_judge_verifies_methodological_review,
        )

    # ── Suite 5: Vector DB (256d) & 4 Classical ML Endpoints ─────────────────
    def _run_suite_vector_and_ml(self) -> None:
        suite = "VectorAndML"

        def e1_vector_status() -> str:
            res = self.client.request("GET", "/ml/vector-status", expected_statuses=(200,))
            data = res.json_data or {}
            dim = int(data.get("dimension") or 0)
            total = int(data.get("totalVectors") or 0)
            counts = data.get("countsByEntity") or {}
            require(dim == 256, f"Expected 256d vector dimension, got {dim}")
            require(total >= 400, f"Expected >= 400 indexed semantic vectors, got {total}")
            for entity_key in ("UNIVERSITY", "PROGRAM", "SCHOLARSHIP", "FACULTY", "VENUE"):
                require(
                    int(counts.get(entity_key) or 0) > 0,
                    f"Expected non-zero vector count for {entity_key}, got {counts}",
                )
            return f"totalVectors={total}, dim={dim}, engine='{data.get('hybridEngine')}'"

        def e2_kmeans_clusters() -> str:
            res = self.client.request("GET", "/ml/clusters?k=4", expected_statuses=(200,))
            clusters = res.json_data
            require(isinstance(clusters, list) and len(clusters) == 4, f"Expected 4 clusters, got {clusters}")
            for c in clusters:
                require(bool(c.get("label")), f"Cluster missing label: {c}")
                require(int(c.get("memberCount") or 0) > 0, f"Cluster has 0 members: {c}")
                require(len(c.get("topKeywords") or []) > 0, f"Cluster missing topKeywords: {c}")
            total_members = sum(int(c.get("memberCount") or 0) for c in clusters)
            return f"k={len(clusters)}, totalClustered={total_members}, labels={[c.get('label') for c in clusters]}"

        def e3_similar_knn() -> str:
            prog_id = self.context.get("sample_program_id") or 1
            res = self.client.request(
                "GET", f"/ml/similar/PROGRAM/{prog_id}?limit=4", expected_statuses=(200,)
            )
            items = res.json_data
            require(isinstance(items, list) and 1 <= len(items) <= 4, f"Expected 1..4 k-NN items, got {items}")
            for item in items:
                require(
                    not (item.get("entityType") == "PROGRAM" and item.get("entityId") == prog_id),
                    "Self entity must be excluded from k-NN neighbors",
                )
                require(0 < int(item.get("matchPercent") or 0) <= 100, f"Invalid matchPercent: {item}")
                require(str(item.get("route") or "").startswith("#/"), f"Invalid neighbor route: {item}")
            return f"neighbors={len(items)}, top='{items[0].get('title')}' ({items[0].get('matchPercent')}%)"

        def e4_admission_readiness_free_locked() -> str:
            prog_id = self.context.get("sample_program_id") or 1
            res = self.client.request(
                "POST",
                "/ml/admission-readiness",
                token=self.tokens.get(PERSONA_NUSRAT),
                payload={
                    "targetType": "PROGRAM",
                    "targetId": prog_id,
                    "hypotheticalCgpa": 4.0,
                    "hypotheticalIelts": 9.0,
                    "extraPublications": 3,
                    "extraProjects": 3,
                },
                expected_statuses=(200,),
            )
            dto = res.json_data or {}
            require(dto.get("whatIfLockedForFree") is True, f"Expected whatIfLockedForFree == True for Free Scholar, got {dto}")
            require(dto.get("whatIfApplied") is False, f"Expected whatIfApplied == False for Free Scholar, got {dto}")
            require(int(dto.get("deltaPercent") or 0) == 0, f"Expected deltaPercent == 0 when locked, got {dto}")
            require(len(dto.get("featureAttributions") or []) == 6, "Expected 6 L2 logistic regression feature attributions")
            return (
                f"baseline={dto.get('baselinePercent')}%, whatIfLockedForFree=True, "
                f"band='{dto.get('readinessBand')}'"
            )

        def e5_admission_readiness_pro_what_if_delta() -> str:
            prog_id = self.context.get("sample_program_id") or 1
            res = self.client.request(
                "POST",
                "/ml/admission-readiness",
                token=self.tokens.get(PERSONA_ARIF),
                payload={
                    "targetType": "PROGRAM",
                    "targetId": prog_id,
                    "hypotheticalCgpa": 4.0,
                    "hypotheticalIelts": 9.0,
                    "extraPublications": 5,
                    "extraProjects": 4,
                },
                expected_statuses=(200,),
            )
            dto = res.json_data or {}
            require(dto.get("whatIfLockedForFree") is False, f"Expected whatIfLockedForFree == False for Pro Arif, got {dto}")
            require(dto.get("whatIfApplied") is True, f"Expected whatIfApplied == True for Pro Arif, got {dto}")
            prob = int(dto.get("probabilityPercent") or 0)
            base = int(dto.get("baselinePercent") or 0)
            delta = int(dto.get("deltaPercent") or 0)
            require(delta == prob - base, f"Expected deltaPercent ({delta}) == prob ({prob}) - base ({base})")
            require(prob >= base and (delta > 0 or base >= 97), f"Expected positive What-If delta, got base={base}, prob={prob}")
            return f"Arif Pro baseline={base}% -> simulated={prob}% (delta=+{delta}%), model='{dto.get('modelLabel')}'"

        def e6_naive_bayes_classify() -> str:
            res = self.client.request(
                "POST",
                "/ml/classify-text",
                payload={
                    "title": "Calibrated Transformer & Graph Neural Architectures for Monsoon Flood Forecasting",
                    "text": (
                        "We benchmark deep learning sequence transformers, Bayesian uncertainty calibration, "
                        "and distributed Python/PyTorch hydrological telemetry pipelines."
                    ),
                },
                expected_statuses=(200,),
            )
            dto = res.json_data or {}
            require(bool(dto.get("primaryDiscipline")), f"Missing primaryDiscipline: {dto}")
            require(int(dto.get("confidencePercent") or 0) > 0, f"Invalid confidencePercent: {dto}")
            require(len(dto.get("suggestedTags") or []) >= 1, f"Expected suggestedTags[]: {dto}")
            require(len(dto.get("distribution") or []) >= 5, f"Expected multi-class probability distribution: {dto}")
            return (
                f"discipline='{dto.get('primaryDiscipline')}' ({dto.get('confidencePercent')}%), "
                f"category='{dto.get('suggestedCategory')}', tags={dto.get('suggestedTags')}"
            )

        self.check(suite, "GET /ml/vector-status reports 256d embeddings across all entity types", e1_vector_status)
        self.check(suite, "GET /ml/clusters?k=4 returns K-Means++ thematic opportunity clusters", e2_kmeans_clusters)
        self.check(suite, "GET /ml/similar/PROGRAM/{id} returns cosine k-NN neighbors", e3_similar_knn)
        self.check(suite, "POST /ml/admission-readiness locks What-If simulator for Free Scholar", e4_admission_readiness_free_locked)
        self.check(suite, "POST /ml/admission-readiness unlocks What-If delta for Pro Arif Hossain", e5_admission_readiness_pro_what_if_delta)
        self.check(suite, "POST /ml/classify-text runs Multinomial Naive Bayes discipline tagger", e6_naive_bayes_classify)

    # ── Suite 6: Subscriptions, 6 Agentic Workflows & Cross-Stack Contracts ──
    def _run_suite_subscriptions_and_agents(self) -> None:
        suite = "AgentsAndContracts"

        def f1_subscriptions_free_vs_pro() -> str:
            free_res = self.client.request(
                "GET", "/subscriptions/me", token=self.tokens.get(PERSONA_NUSRAT), expected_statuses=(200,)
            )
            free_sub = free_res.json_data or {}
            require(free_sub.get("plan") == "FREE_SCHOLAR", f"Expected FREE_SCHOLAR for Nusrat, got {free_sub}")
            require(free_sub.get("isPro") is False and free_sub.get("unlimitedAi") is False, f"Invalid Free perks: {free_sub}")

            pro_res = self.client.request(
                "GET", "/subscriptions/me", token=self.tokens.get(PERSONA_ARIF), expected_statuses=(200,)
            )
            pro_sub = pro_res.json_data or {}
            require(pro_sub.get("plan") == "RESEARCHER_PRO", f"Expected RESEARCHER_PRO for Arif, got {pro_sub}")
            require(pro_sub.get("billingCycle") == "PPP_SCHOLAR", f"Expected PPP_SCHOLAR billingCycle for Arif, got {pro_sub}")
            require(
                pro_sub.get("isPro") is True
                and pro_sub.get("unlimitedAi") is True
                and pro_sub.get("whatIfSimulatorUnlocked") is True
                and pro_sub.get("rebuttalMatrixUnlocked") is True,
                f"Expected full Researcher Pro perks unlocked for Arif, got {pro_sub}",
            )
            return (
                f"Nusrat={free_sub.get('plan')}(creditsRem={free_sub.get('aiCreditsRemaining')}), "
                f"Arif={pro_sub.get('plan')}/{pro_sub.get('billingCycle')}(${pro_sub.get('monthlyPriceUsd')}/mo)"
            )

        def f2_agent_paper_synthesis() -> str:
            mat = self.context.get("farhan_material") or {}
            mat_id = mat.get("id")
            require(mat_id is not None, "Missing farhan_material id")
            res = self.client.request(
                "POST",
                "/ai-workflows/paper-synthesis",
                token=self.tokens.get(PERSONA_ARIF),
                payload={"materialId": mat_id},
                expected_statuses=(200,),
            )
            dto = res.json_data or {}
            require(bool(dto.get("methodologicalThesis")), f"Missing methodologicalThesis: {dto}")
            require(len(dto.get("agentSteps") or []) >= 3, f"Expected multi-step agent trace: {dto}")
            require(len(dto.get("keyAssumptions") or []) >= 1, f"Missing keyAssumptions: {dto}")
            require(len(dto.get("vivaPrepQuestions") or []) >= 1, f"Missing vivaPrepQuestions: {dto}")
            require("\u2014" not in json.dumps(dto), "Paper synthesis output must contain zero em-dashes")
            return f"provider='{dto.get('providerUsed')}', steps={len(dto.get('agentSteps') or [])}, related={len(dto.get('relatedLibraryResources') or [])}"

        def f3_agent_correspondence_and_critic() -> str:
            farhan_id = self.context.get("farhan_user_id")
            prog_id = self.context.get("sample_program_id") or 1
            arif_token = self.tokens.get(PERSONA_ARIF)

            cop_res = self.client.request(
                "POST",
                "/ai-workflows/correspondence-copilot",
                token=arif_token,
                payload={
                    "mode": "CANDIDATE_OUTREACH",
                    "facultyId": farhan_id,
                    "draftContext": "Proposing Bayesian sensor drift calibration across deltaic telemetry stations.",
                },
                expected_statuses=(200,),
            )
            cop = cop_res.json_data or {}
            require(bool(cop.get("draftedMessage")), f"Missing draftedMessage in correspondence-copilot: {cop}")

            crit_res = self.client.request(
                "POST",
                "/ai-workflows/application-critic",
                token=arif_token,
                payload={
                    "targetType": "PROGRAM",
                    "targetId": prog_id,
                    "statementText": (
                        "My doctoral research investigates spatiotemporal exposure mapping, calibrated quantile "
                        "forecasting, and reproducible open-source Python sensor pipelines for climate adaptation."
                    ),
                    "highlightsText": "CGPA 3.84/4.00, 1 peer-reviewed publication, 2 telemetry pipelines",
                },
                expected_statuses=(200,),
            )
            crit = crit_res.json_data or {}
            require(0 < int(crit.get("overallScore") or 0) <= 100, f"Invalid application-critic overallScore: {crit}")
            require(len(crit.get("revisionActions") or []) >= 1, f"Missing revisionActions: {crit}")
            return f"copilotProvider='{cop.get('providerUsed')}', criticScore={crit.get('overallScore')}/100"

        def f4_agent_grant_forum_rebuttal() -> str:
            arif_token = self.tokens.get(PERSONA_ARIF)

            # Fetch a live funding campaign & forum thread for grounded agentic verification
            camp_res = self.client.request("GET", "/funding/campaigns", expected_statuses=(200,))
            campaigns = camp_res.json_data or []
            require(isinstance(campaigns, list) and len(campaigns) >= 1, "Expected >= 1 funding campaign")
            camp_id = campaigns[0]["id"]

            grant_res = self.client.request(
                "POST",
                "/ai-workflows/grant-diligence",
                token=arif_token,
                payload={"campaignId": camp_id, "focusArea": "Milestone verifiability and open-data budget"},
                expected_statuses=(200,),
            )
            grant = grant_res.json_data or {}
            require(bool(grant.get("diligenceVerdict")), f"Missing diligenceVerdict: {grant}")

            threads_res = self.client.request("GET", "/forums/threads?page=0&size=5", expected_statuses=(200,))
            threads = (threads_res.json_data or {}).get("content") or []
            require(len(threads) >= 1, "Expected >= 1 seeded forum thread")
            thread_id = threads[0]["id"]

            forum_res = self.client.request(
                "POST",
                "/ai-workflows/forum-grounding",
                token=arif_token,
                payload={"threadId": thread_id, "draftPerspective": "Compare rolling holdout splits vs random k-fold."},
                expected_statuses=(200,),
            )
            grounded = forum_res.json_data or {}
            require(bool(grounded.get("synthesizedReply")), f"Missing synthesizedReply: {grounded}")

            reb_res = self.client.request(
                "POST",
                "/ai-workflows/rebuttal-matrix",
                token=arif_token,
                payload={
                    "manuscriptTitle": "Spatiotemporal Exposure Mapping in Deltaic Cities",
                    "targetVenue": "Water Resources Research",
                    "reviewerComments": (
                        "1. Clarify out-of-season calibration drift across ultrasonic gauges.\n"
                        "2. Report subgroup MAE during top-decile monsoon surge peaks."
                    ),
                },
                expected_statuses=(200,),
            )
            reb = reb_res.json_data or {}
            require(len(reb.get("rows") or []) >= 2, f"Expected >= 2 rebuttal rows, got {reb}")
            return (
                f"grantScore={grant.get('verifiabilityScore')}, "
                f"forumCites={len(grounded.get('citedSources') or [])}, "
                f"rebuttalRows={len(reb.get('rows') or [])}"
            )

        def f5_saved_items_idempotent_lifecycle() -> str:
            arif_token = self.tokens.get(PERSONA_ARIF)
            venue_id = self.context.get("sample_venue_id") or 1

            # Clean up first if already saved from an interrupted prior run
            existing = self.client.request(
                "GET", "/saved-items", token=arif_token, expected_statuses=(200,)
            ).json_data or []
            for row in existing:
                if row.get("itemType") == "VENUE" and row.get("itemId") == venue_id:
                    self.client.request(
                        "DELETE", f"/saved-items/{row['id']}", token=arif_token, expected_statuses=(200, 204)
                    )

            created_res = self.client.request(
                "POST",
                "/saved-items",
                token=arif_token,
                payload={"itemType": "VENUE", "itemId": venue_id},
                expected_statuses=(200, 201),
            )
            created = created_res.json_data or {}
            saved_id = created.get("id")
            require(saved_id is not None and bool(created.get("title")), f"Expected enriched SavedItemResponse: {created}")

            # Duplicate save returns 409 CONFLICT
            self.client.request(
                "POST",
                "/saved-items",
                token=arif_token,
                payload={"itemType": "VENUE", "itemId": venue_id},
                expected_statuses=(409,),
            )

            # Delete restores clean state
            self.client.request(
                "DELETE", f"/saved-items/{saved_id}", token=arif_token, expected_statuses=(200, 204)
            )
            return f"VENUE #{venue_id} saved (id={saved_id}, route='{created.get('route')}'), dup->409, deleted cleanly"

        def f6_public_and_advisor_endpoints() -> str:
            arif_token = self.tokens.get(PERSONA_ARIF)
            admin_token = self.tokens.get(PERSONA_ADMIN)

            faqs = self.client.request("GET", "/faqs", expected_statuses=(200,)).json_data
            require(isinstance(faqs, list) and len(faqs) >= 1, f"Expected non-empty FAQs list, got {faqs}")

            # Blank contact submission must return 400 validation error without polluting DB
            self.client.request(
                "POST",
                "/contact",
                payload={"name": "", "email": "not-an-email", "subject": "", "message": ""},
                expected_statuses=(400,),
            )

            counsellor = self.client.request(
                "POST",
                "/agent/counsellor",
                payload={"message": "Master's programmes in machine learning or climate science", "history": []},
                expected_statuses=(200,),
            ).json_data or {}
            require(isinstance(counsellor.get("reply"), str) and bool(counsellor["reply"].strip()), "Empty counsellor reply")
            require(isinstance(counsellor.get("citations"), list), "Counsellor citations must be a list")

            digest = self.client.request(
                "GET", "/agent/digest", token=arif_token, expected_statuses=(200,)
            ).json_data or {}
            for bucket in ("urgent", "approaching", "webinars"):
                require(isinstance(digest.get(bucket), list), f"Digest bucket '{bucket}' must be a list")

            stats = self.client.request(
                "GET", "/admin/stats", token=admin_token, expected_statuses=(200,)
            ).json_data or {}
            require(int(stats.get("universities") or 0) >= 100, f"Admin stats universities mismatch: {stats}")

            return (
                f"faqs={len(faqs)}, contactValidation=400, counsellorCites={len(counsellor.get('citations') or [])}, "
                f"digestBucketsOK=True, adminStatsUnis={stats.get('universities')}"
            )

        def f7_admin_ai_cascade_and_security_headers() -> str:
            arif_token = self.tokens.get(PERSONA_ARIF)
            admin_token = self.tokens.get(PERSONA_ADMIN)

            # Non-admin must be denied access to AI provider key vault
            self.client.request(
                "GET", "/admin/ai-config", token=arif_token, expected_statuses=(403,)
            )

            cfg_res = self.client.request(
                "GET", "/admin/ai-config", token=admin_token, expected_statuses=(200,)
            )
            cfg = cfg_res.json_data or {}
            nosniff = cfg_res.headers.get("x-content-type-options", "").lower()
            require(nosniff == "nosniff", f"Expected X-Content-Type-Options=nosniff, got '{nosniff}'")

            gem_cat = cfg.get("availableGeminiCatalog") or []
            groq_cat = cfg.get("availableGroqCatalog") or []
            require(len(gem_cat) >= 8 and "gemini-2.5-flash" in gem_cat, f"Unexpected Gemini catalog: {gem_cat}")
            require(len(groq_cat) >= 5 and "llama-3.3-70b-versatile" in groq_cat, f"Unexpected Groq catalog: {groq_cat}")

            if cfg.get("geminiPrimaryConfigured"):
                masked = str(cfg.get("geminiPrimaryKeyMasked") or "")
                require(
                    ("..." in masked or "*" in masked or "\u2026" in masked) and len(masked) <= 24,
                    f"Expected masked Gemini primary key, got length={len(masked)}",
                )

            probe = self.client.request(
                "POST", "/admin/ai-config/test", token=admin_token, payload={}, expected_statuses=(200,)
            ).json_data or {}
            require(bool(probe.get("resolvedProvider")), f"Missing resolvedProvider in /admin/ai-config/test: {probe}")
            require(bool(probe.get("sampleReply")), f"Missing sampleReply in /admin/ai-config/test: {probe}")

            return (
                f"nosniff={nosniff}, geminiCatalog={len(gem_cat)}, groqCatalog={len(groq_cat)}, "
                f"maskedKey='{cfg.get('geminiPrimaryKeyMasked')}', probeResolved='{probe.get('resolvedProvider')}/{probe.get('resolvedModel')}'"
            )

        self.check(suite, "GET /subscriptions/me differentiates Free Scholar vs Researcher Pro PPP", f1_subscriptions_free_vs_pro)
        self.check(suite, "POST /ai-workflows/paper-synthesis runs copyright-safe multi-step synthesis", f2_agent_paper_synthesis)
        self.check(suite, "POST /ai-workflows/{correspondence-copilot,application-critic} succeed", f3_agent_correspondence_and_critic)
        self.check(suite, "POST /ai-workflows/{grant-diligence,forum-grounding,rebuttal-matrix} succeed", f4_agent_grant_forum_rebuttal)
        self.check(suite, "SavedItems lifecycle (POST enriched -> 409 duplicate -> DELETE cleanup)", f5_saved_items_idempotent_lifecycle)
        self.check(suite, "FAQs, Contact 400 guard, Counsellor, Digest & Admin Stats contracts", f6_public_and_advisor_endpoints)
        self.check(suite, "Admin AI Cascade Vault (403 non-admin, masked keys, 2.5-3.8 & Groq catalog, nosniff)", f7_admin_ai_cascade_and_security_headers)


def _run_offline_self_test() -> int:
    """Runs an in-process mock HTTP server smoke check to verify runner mechanics."""
    import http.server
    import socketserver
    import threading

    class MockHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send(self, code: int, body: Any) -> None:
            payload = json.dumps(body).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self) -> None:
            if self.path.startswith("/api/v1/ml/vector-status"):
                self._send(
                    200,
                    {
                        "totalVectors": 920,
                        "dimension": 256,
                        "provider": "local-semantic-256d",
                        "hybridEngine": "Hybrid Vector DB (256d) + BM25/TF-IDF (RRF)",
                        "countsByEntity": {
                            "UNIVERSITY": 144,
                            "PROGRAM": 290,
                            "SCHOLARSHIP": 119,
                            "FACULTY": 58,
                            "VENUE": 60,
                        },
                    },
                )
            else:
                self._send(404, {"message": "Not mocked"})

    with socketserver.TCPServer(("127.0.0.1", 0), MockHandler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        client = ApiClient(f"http://127.0.0.1:{port}/api/v1", timeout=5.0)
        res = client.request("GET", "/ml/vector-status", expected_statuses=(200,))
        assert res.json_data["dimension"] == 256
        httpd.shutdown()
    print("[SELF-TEST] ApiClient & assertion harness verified cleanly.")
    return 0


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="InsightNest Live Full-Stack QA Verification Runner (25+ E2E assertions)."
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("INSIGHTNEST_API_URL", DEFAULT_BASE_URL),
        help=f"Base API v1 URL (default: {DEFAULT_BASE_URL})",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=30.0,
        help="Per-request HTTP timeout in seconds (default: 30.0)",
    )
    parser.add_argument(
        "--json-out",
        default="",
        help="Optional file path to write structured JSON QA report",
    )
    parser.add_argument(
        "--fail-fast",
        action="store_true",
        help="Stop immediately on the first failed assertion",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run an offline self-test of the HTTP client harness and exit",
    )
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    args = parse_args(argv)
    if args.self_test:
        return _run_offline_self_test()

    print("=" * 78)
    print("InsightNest Full-Platform Live QA Verification Suite")
    print(f"Target Base URL : {args.base_url}")
    print(f"Request Timeout : {args.timeout:.1f}s")
    print("=" * 78)

    started = time.perf_counter()
    client = ApiClient(base_url=args.base_url, timeout=args.timeout)
    runner = FullPlatformQaRunner(client=client, fail_fast=args.fail_fast)

    try:
        all_passed = runner.run_all()
    except QaAssertionFailure:
        all_passed = False

    total_ms = (time.perf_counter() - started) * 1000.0
    passed_count = sum(1 for r in runner.records if r.passed)
    failed_count = len(runner.records) - passed_count

    print("-" * 78)
    print(
        f"QA Summary: {passed_count}/{len(runner.records)} assertions passed, "
        f"{failed_count} failed in {total_ms / 1000.0:.2f}s"
    )
    if failed_count > 0:
        print("Failed Assertions:")
        for rec in runner.records:
            if not rec.passed:
                print(f"  - #{rec.index:02d} [{rec.suite}] {rec.name}: {rec.detail}")
    print("=" * 78)

    if args.json_out:
        report = {
            "baseUrl": args.base_url,
            "totalAssertions": len(runner.records),
            "passed": passed_count,
            "failed": failed_count,
            "allPassed": all_passed,
            "durationMs": round(total_ms, 2),
            "assertions": [asdict(r) for r in runner.records],
        }
        out_dir = os.path.dirname(os.path.abspath(args.json_out))
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        with open(args.json_out, "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=2)
        print(f"Wrote JSON report to {args.json_out}")

    return 0 if all_passed and len(runner.records) >= 25 else 1


if __name__ == "__main__":
    sys.exit(main())
