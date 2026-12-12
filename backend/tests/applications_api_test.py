"""Exercise application routes against a disposable local CareerTrack instance."""

import http.client
import json
import os
import sys
import unittest
from datetime import datetime
from urllib.parse import quote, urlencode, urlsplit
from uuid import uuid4


class ApplicationApiTest(unittest.TestCase):
    def request(self, method, path, expected, *, data=None, cookie=None, csrf=True):
        connection = http.client.HTTPConnection(self.origin.hostname, self.origin.port, timeout=10)
        headers = {}
        if method != "GET":
            headers["Origin"] = self.origin.geturl()
            if csrf:
                headers["X-CareerTrack-CSRF"] = "1"
        if data is not None:
            headers["Content-Type"] = "application/json"
        if cookie:
            headers["Cookie"] = cookie
        try:
            connection.request(method, path, json.dumps(data) if data is not None else None, headers)
            response = connection.getresponse()
            body = response.read()
            self.assertEqual(response.status, expected, (method, path, body))
            return (json.loads(body) if body else None), response.getheader("Set-Cookie")
        finally:
            connection.close()

    def register(self):
        _, cookie = self.request("POST", "/api/auth/register", 200, data={
            "email": f"crud-{uuid4().hex}@example.test",
            "displayName": "CRUD Test",
            "password": uuid4().hex,
        })
        return cookie.split(";", 1)[0]

    def test_application_lifecycle_and_ownership(self):
        owner, other = self.register(), self.register()
        collection = "/api/applications"
        payload = {
            "company_name": "Aster's Workshop",
            "role_title": "Design Engineer",
            "location": "Dubai",
            "employment_type": "full-time",
            "job_url": "https://jobs.example.test/engineering",
            "applied_on": "2026-12-11",
            "deadline": "2027-01-14",
            "salary_min": "75000.00",
            "salary_max": "95000.00",
            "currency": "USD",
            "source": "Company site",
            "status": "applied",
            "follow_up_on": "2026-12-18",
            "notes": "Ask about the team.\nBring portfolio samples.",
        }
        self.request("GET", collection, 401)
        self.request("POST", collection, 403, cookie=owner, data=payload, csrf=False)
        for invalid in [
            {"company_name": " "}, {"status": "closed"}, {"applied_on": "2026-02-29"},
            {"salary_max": "70000"}, {"currency": None}, {"job_url": "javascript:alert(1)"},
        ]:
            self.request("POST", collection, 400, cookie=owner, data={**payload, **invalid})

        created, _ = self.request("POST", collection, 201, cookie=owner, data=payload)
        resource = f"{collection}/{created['id']}"
        try:
            rows, _ = self.request("GET", collection, 200, cookie=owner)
            self.assertEqual([row["id"] for row in rows], [created["id"]])
            first, _ = self.request("GET", resource, 200, cookie=owner)
            self.assertEqual({key: first[key] for key in payload}, payload)
            self.assertNotIn("user_id", first)
            self.assertEqual([entry["kind"] for entry in first["follow_up_history"]], ["set"])
            self.assertEqual(first["follow_up_history"][0]["changed_at"], first["created_at"])
            self.assertEqual([(h["previous_status"], h["new_status"]) for h in first["status_history"]],
                             [(None, "applied")])

            rows, _ = self.request("GET", collection, 200, cookie=other)
            self.assertEqual(rows, [])
            self.request("GET", resource, 404, cookie=other)
            self.request("PUT", resource, 404, cookie=other, data=payload)
            self.request("DELETE", resource, 404, cookie=other)
            self.request("PUT", resource, 403, cookie=owner, data=payload, csrf=False)
            self.request("DELETE", resource, 403, cookie=owner, csrf=False)

            updated = {**payload, "status": "interview", "notes": None, "salary_min": None}
            self.request("PUT", resource, 204, cookie=owner, data=updated)
            updated_row, _ = self.request("GET", resource, 200, cookie=owner)
            self.assertEqual({key: updated_row[key] for key in updated}, updated)
            self.request("PUT", resource + "/status", 204, cookie=owner, data={"status": "offer"})
            self.request("PUT", resource + "/status", 204, cookie=owner, data={"status": "offer"})
            self.request("PUT", resource, 400, cookie=owner, data={**updated, "status": "rejected", "currency": None})
            final, _ = self.request("GET", resource, 200, cookie=owner)
            self.assertEqual(final["status"], "offer")
            self.assertEqual([(h["previous_status"], h["new_status"]) for h in final["status_history"]],
                             [(None, "applied"), ("applied", "interview"), ("interview", "offer")])
            self.assertTrue(all(h["changed_at"] for h in final["status_history"]))
        finally:
            self.request("DELETE", resource, 204, cookie=owner)
        self.request("GET", resource, 404, cookie=owner)
        self.request("DELETE", resource, 404, cookie=owner)
        rows, _ = self.request("GET", collection, 200, cookie=owner)
        self.assertEqual(rows, [])


    def test_application_details_and_activity_ownership(self):
        owner, other = self.register(), self.register()
        payload = {"company_name": "Fieldwork Studio", "role_title": "Designer", "status": "saved"}
        first, _ = self.request("POST", "/api/applications", 201, cookie=owner, data=payload)
        second, _ = self.request("POST", "/api/applications", 201, cookie=owner, data=payload)
        application = f"/api/applications/{first['id']}"
        second_application = f"/api/applications/{second['id']}"
        details = {
            "job_description": "Design accessible tools.\nWork with a small product team.",
            "recruiter_name": "Robin Hale",
            "recruiter_email": "recruiter@example.test",
        }
        interview = {
            "title": "Portfolio review",
            "starts_at": "2027-01-15T11:00:00Z",
            "ends_at": "2027-01-15T11:45:00Z",
            "location": "Video call",
        }
        try:
            self.request("PUT", application + "/details", 404, cookie=other, data=details)
            self.request("PUT", application + "/details", 403, cookie=owner, data=details, csrf=False)
            self.request("PUT", application + "/details", 400, cookie=owner,
                         data={**details, "recruiter_email": "invalid"})
            self.request("PUT", application + "/details", 204, cookie=owner, data=details)
            self.request("PUT", application + "/status", 404, cookie=other, data={"status": "interview"})
            self.request("PUT", application + "/status", 204, cookie=owner, data={"status": "interview"})
            follow_up = {"follow_up_on": "2027-01-16"}
            self.request("PUT", application + "/follow-up", 404, cookie=other, data=follow_up)
            self.request("PUT", application + "/follow-up", 204, cookie=owner, data=follow_up)

            self.request("POST", application + "/notes", 404, cookie=other, data={"body": "Foreign note"})
            self.request("POST", application + "/notes", 400, cookie=owner, data={"body": " "})
            note, _ = self.request("POST", application + "/notes", 201, cookie=owner, data={"body": "First note"})
            note_url = f"{application}/notes/{note['id']}"
            self.request("PUT", note_url, 404, cookie=other, data={"body": "Foreign edit"})
            self.request("PUT", f"{second_application}/notes/{note['id']}", 404,
                         cookie=owner, data={"body": "Wrong application"})
            self.request("DELETE", note_url, 404, cookie=other)

            before, _ = self.request("GET", application, 200, cookie=owner)
            original = before["note_entries"][0]
            self.assertIsNone(original["updated_at"])
            self.request("PUT", note_url, 204, cookie=owner, data={"body": "Edited note"})

            self.request("POST", application + "/interviews", 404, cookie=other, data=interview)
            self.request("POST", application + "/interviews", 400, cookie=owner,
                         data={**interview, "ends_at": interview["starts_at"]})
            scheduled, _ = self.request("POST", application + "/interviews", 201, cookie=owner, data=interview)
            outcome_url = f"{application}/interviews/{scheduled['id']}/outcome"
            self.request("PUT", outcome_url, 404, cookie=other, data={"outcome": "advanced"})
            self.request("PUT", f"{second_application}/interviews/{scheduled['id']}/outcome",
                         404, cookie=owner, data={"outcome": "advanced"})
            self.request("PUT", outcome_url, 400, cookie=owner, data={"outcome": "invalid"})
            self.request("PUT", outcome_url, 204, cookie=owner, data={"outcome": "advanced"})
            self.request("GET", application, 404, cookie=other)
            after, _ = self.request("GET", application, 200, cookie=owner)
            self.assertEqual({key: after[key] for key in details}, details)
            self.assertEqual(after["status"], "interview")
            self.assertEqual(after["follow_up_on"], follow_up["follow_up_on"])
            edited = after["note_entries"][0]
            self.assertEqual(edited["body"], "Edited note")
            self.assertEqual(edited["created_at"], original["created_at"])
            self.assertIsNotNone(edited["updated_at"])
            self.assertEqual(after["interviews"][0]["id"], scheduled["id"])
            self.assertEqual(after["interviews"][0]["outcome"], "advanced")
            self.assertIsNotNone(after["interviews"][0]["created_at"])
            self.assertIsNotNone(after["interviews"][0]["outcome_recorded_at"])

            schedule, _ = self.request("GET", "/api/interviews", 200, cookie=owner)
            self.assertEqual([entry["application_id"] for entry in schedule], [first["id"]])
            foreign_schedule, _ = self.request("GET", "/api/interviews", 200, cookie=other)
            self.assertEqual(foreign_schedule, [])
            self.request("DELETE", note_url, 204, cookie=owner)
            self.request("PUT", application + "/follow-up", 204, cookie=owner, data={"follow_up_on": None})
            final, _ = self.request("GET", application, 200, cookie=owner)
            self.assertEqual(final["note_entries"], [])
            self.assertIsNone(final["follow_up_on"])
        finally:
            self.request("DELETE", application, 204, cookie=owner)
            self.request("DELETE", second_application, 204, cookie=owner)
        schedule, _ = self.request("GET", "/api/interviews", 200, cookie=owner)
        self.assertEqual(schedule, [])


    def test_private_documents_are_independent_and_replaceable(self):
        owner, other = self.register(), self.register()
        application, _ = self.request("POST", "/api/applications", 201, cookie=owner, data={
            "company_name": "Document Test", "role_title": "Designer", "status": "saved",
        })
        app_path = f"/api/applications/{application['id']}"
        original = b"%PDF-1.7\nOriginal\x00\xff"
        replacement = b"%PDF-1.7\nReplacement"
        filename = "Résumé (final).pdf"

        def document(method, kind, status, cookie, payload=None, csrf=True):
            connection = http.client.HTTPConnection(self.origin.hostname, self.origin.port, timeout=10)
            headers = {"Cookie": cookie, "Origin": self.origin.geturl()}
            if csrf:
                headers["X-CareerTrack-CSRF"] = "1"
            if payload is not None:
                headers["Content-Type"] = "application/octet-stream"
                headers["X-CareerTrack-Filename"] = quote(filename)
            try:
                connection.request(method, f"{app_path}/documents/{kind}", payload, headers)
                response = connection.getresponse()
                body = response.read()
                self.assertEqual(response.status, status, (method, kind, body[:200]))
                return body, response.headers
            finally:
                connection.close()

        try:
            document("GET", "resume", 404, owner)
            document("PUT", "resume", 400, owner, b"Not a PDF")
            document("PUT", "resume", 403, owner, original, csrf=False)
            document("PUT", "resume", 404, other, original)
            uploaded, _ = document("PUT", "resume", 200, owner, original)
            self.assertEqual(json.loads(uploaded)["filename"], filename)
            body, headers = document("GET", "resume", 200, owner)
            self.assertEqual(body, original)
            self.assertIn("attachment;", headers["Content-Disposition"])
            self.assertIn("UTF-8''" + quote(filename), headers["Content-Disposition"])
            self.assertEqual(headers["Cache-Control"], "no-store")
            document("GET", "resume", 404, other)
            document("DELETE", "resume", 404, other)
            document("PUT", "cover-letter", 200, owner, original)
            document("PUT", "resume", 200, owner, replacement)
            self.assertEqual(document("GET", "resume", 200, owner)[0], replacement)
            self.assertEqual(document("GET", "cover-letter", 200, owner)[0], original)
            details, _ = self.request("GET", app_path, 200, cookie=owner)
            self.assertEqual(details["documents"]["resume"]["size"], len(replacement))
            document("DELETE", "resume", 204, owner)
            document("GET", "resume", 404, owner)
        finally:
            self.request("DELETE", app_path, 204, cookie=owner)
        document("GET", "cover-letter", 404, owner)


    def test_application_search_filters_and_sorts_are_scoped(self):
        owner, other = self.register(), self.register()
        collection = "/api/applications"
        base = {
            "company_name": "Zulu & Co", "role_title": "Analyst", "status": "applied",
            "location": "Dubai", "employment_type": "full-time", "applied_on": "2026-12-01",
            "source": "Referral", "follow_up_on": "2026-12-09",
        }

        def create(data, cookie=owner):
            row, _ = self.request("POST", collection, 201, cookie=cookie, data=data)
            return row["id"]

        def matches(cookie=owner, **filters):
            rows, _ = self.request("GET", f"{collection}?{urlencode(filters)}", 200, cookie=cookie)
            return [row["id"] for row in rows]

        older = create(base)
        newer = create({**base, "company_name": "Alpha", "role_title": "Engineer",
                        "status": "screening", "location": "Abu Dhabi", "employment_type": "contract",
                        "source": "Company site", "applied_on": "2026-12-10", "follow_up_on": "2026-12-12"})
        undated = create({**base, "company_name": "Beta", "role_title": "Designer",
                          "status": "saved", "applied_on": None, "follow_up_on": None})
        foreign = create(base, other)
        try:
            for term in ["zulu &", "ANALYST", "dubai"]:
                self.assertIn(older, matches(q=term))
                self.assertNotIn(foreign, matches(q=term))
            self.assertEqual(matches(q="%", status="applied"), [])
            self.assertEqual(matches(q="abu", status="screening", employment_type="contract",
                                     applied_from="2026-12-10", applied_to="2026-12-10",
                                     source="company SITE", follow_up="today", as_of="2026-12-12"), [newer])
            self.assertEqual(matches(applied_from="2026-12-01", applied_to="2026-12-05"), [older])
            self.assertEqual(matches(follow_up="none"), [undated])
            self.assertEqual(matches(follow_up="overdue", as_of="2026-12-12"), [older])
            self.assertEqual(matches(follow_up="upcoming", as_of="2026-12-09"), [newer])
            self.assertEqual(matches(status="applied", sort="oldest"), [older])
            self.assertEqual(matches(applied_to="2026-12-11", sort="oldest"), [older, newer])
            self.assertEqual(matches(applied_to="2026-12-11", sort="newest"), [newer, older])
            self.assertEqual(matches(sort="company"), [newer, undated, older])
            self.assertEqual(matches(sort="job-title"), [older, undated, newer])
            self.request("POST", f"{collection}/{older}/notes", 201, cookie=owner, data={"body": "New note"})
            self.assertEqual(matches(sort="last-updated")[0], older)
            self.assertEqual(matches(other, q="dubai"), [foreign])
            self.request("GET", collection + "?sort=unknown", 400, cookie=owner)
            self.request("GET", collection + "?applied_from=2026-12-10&applied_to=2026-12-01", 400, cookie=owner)
        finally:
            for record in (older, newer, undated):
                self.request("DELETE", f"{collection}/{record}", 204, cookie=owner)
            self.request("DELETE", f"{collection}/{foreign}", 204, cookie=other)


    def test_manage_multiple_interview_rounds_and_reschedule(self):
        owner, other = self.register(), self.register()
        applications = "/api/applications"
        payload = {"company_name": "Round Test", "role_title": "Engineer", "status": "interview"}
        application, _ = self.request("POST", applications, 201, cookie=owner, data=payload)
        other_app, _ = self.request("POST", applications, 201, cookie=owner, data=payload)
        root = f"{applications}/{application['id']}"
        rounds = root + "/interviews"
        hr = {
            "title": "Round 1", "starts_at": "2027-01-10T06:00:00.123456Z", "interview_type": "hr",
            "interviewer_name": "Morgan", "location": "https://meet.example.test/round1",
            "preparation_notes": "Bring questions about the role.", "outcome": "completed",
        }
        technical = {
            **hr, "title": "Round 2", "interview_type": "technical", "outcome": None,
            "starts_at": "2027-01-15T07:00:00Z", "ends_at": "2027-01-15T07:45:00Z",
        }
        try:
            self.request("POST", rounds, 400, cookie=owner, data={**hr, "interview_type": "invalid"})
            first, _ = self.request("POST", rounds, 201, cookie=owner, data=hr)
            second, _ = self.request("POST", rounds, 201, cookie=owner, data=technical)
            self.assertEqual(first["outcome"], "completed")
            self.assertIsNotNone(first["outcome_recorded_at"])
            self.assertEqual(datetime.fromisoformat(first["starts_at"]), datetime.fromisoformat(hr["starts_at"]))
            self.assertIsNone(second["outcome_recorded_at"])
            self.assertEqual(second["preparation_notes"], technical["preparation_notes"])

            second_path = f"{rounds}/{second['id']}"
            edited = {**technical, "starts_at": "2027-01-18T08:00:00Z", "ends_at": None, "interviewer_name": "Robin"}
            self.request("PUT", second_path, 404, cookie=other, data=edited)
            self.request("PUT", f"{applications}/{other_app['id']}/interviews/{second['id']}",
                         404, cookie=owner, data=edited)
            self.request("DELETE", second_path, 404, cookie=other)
            self.request("DELETE", second_path, 403, cookie=owner, csrf=False)
            self.request("PUT", second_path, 400, cookie=owner,
                         data={**edited, "ends_at": "2027-01-18T07:59:59.999Z"})

            rescheduled, _ = self.request("PUT", second_path, 200, cookie=owner, data=edited)
            self.assertEqual(rescheduled["id"], second["id"])
            self.assertEqual(rescheduled["created_at"], second["created_at"])
            self.assertEqual(rescheduled["original_starts_at"], second["starts_at"])
            self.assertIsNotNone(rescheduled["rescheduled_at"])
            self.assertEqual(datetime.fromisoformat(rescheduled["starts_at"]), datetime.fromisoformat(edited["starts_at"]))
            self.assertEqual(rescheduled["interviewer_name"], "Robin")
            rows, _ = self.request("GET", "/api/interviews", 200, cookie=owner)
            self.assertEqual([row["id"] for row in rows], [first["id"], second["id"]])
            self.assertTrue(all(row["application_id"] == application["id"] for row in rows))
            foreign, _ = self.request("GET", "/api/interviews", 200, cookie=other)
            self.assertEqual(foreign, [])
            self.request("DELETE", second_path, 204, cookie=owner)
            details, _ = self.request("GET", root, 200, cookie=owner)
            self.assertEqual([row["id"] for row in details["interviews"]], [first["id"]])
        finally:
            for app in (application, other_app):
                self.request("DELETE", f"{applications}/{app['id']}", 204, cookie=owner)


    def test_follow_up_completion_rescheduling_and_ownership(self):
        owner, other = self.register(), self.register()
        collection = "/api/applications"
        payload = {"company_name": "Follow-up Test", "role_title": "Designer", "status": "applied"}
        application, _ = self.request("POST", collection, 201, cookie=owner, data=payload)
        resource = f"{collection}/{application['id']}"
        follow_up = resource + "/follow-up"
        complete = follow_up + "/complete"
        original = {"follow_up_on": "2026-12-12"}
        rescheduled = {"follow_up_on": "2026-12-16"}

        def matches(state, as_of="2026-12-12", cookie=owner):
            rows, _ = self.request("GET", f"{collection}?follow_up={state}&as_of={as_of}", 200, cookie=cookie)
            return [row["id"] for row in rows]

        try:
            self.request("PUT", complete, 404, data=original, cookie=owner)
            self.request("PUT", follow_up, 404, data=original, cookie=other)
            self.request("PUT", follow_up, 204, data=original, cookie=owner)
            self.assertEqual(matches("today"), [application["id"]])
            self.assertEqual(matches("upcoming", as_of="2026-12-11"), [application["id"]])
            self.assertEqual(matches("overdue", as_of="2026-12-13"), [application["id"]])
            self.assertEqual(matches("today", cookie=other), [])

            self.request("PUT", complete, 404, data=original, cookie=other)
            self.request("PUT", complete, 403, data=original, cookie=owner, csrf=False)
            completed, _ = self.request("PUT", complete, 200, data=original, cookie=owner)
            repeated, _ = self.request("PUT", complete, 200, data=original, cookie=owner)
            self.assertEqual(completed, repeated)
            after, _ = self.request("GET", resource, 200, cookie=owner)
            self.assertEqual(after["follow_up_on"], original["follow_up_on"])
            self.assertEqual(after["follow_up_completed_at"], completed["follow_up_completed_at"])
            self.assertEqual(matches("completed"), [application["id"]])
            self.assertEqual(matches("today"), [])
            self.assertEqual(matches("overdue", as_of="2026-12-13"), [])
            self.assertEqual(matches("upcoming", as_of="2026-12-11"), [])
            self.assertEqual(matches("none"), [])

            self.request("PUT", resource, 204, data={**payload, **original}, cookie=owner)
            self.assertEqual(matches("completed"), [application["id"]])
            self.request("PUT", resource, 204, data={**payload, **rescheduled}, cookie=owner)
            self.assertEqual(matches("completed"), [])
            self.assertEqual(matches("upcoming"), [application["id"]])
            self.request("PUT", complete, 404, data=original, cookie=owner)
            self.request("PUT", complete, 200, data=rescheduled, cookie=owner)
            self.request("PUT", follow_up, 204, data=rescheduled, cookie=owner)
            self.assertEqual(matches("upcoming"), [application["id"]])
            self.request("PUT", follow_up, 204, data={"follow_up_on": None}, cookie=owner)
            self.assertEqual(matches("none"), [application["id"]])
            self.request("GET", resource, 404, cookie=other)
            details, _ = self.request("GET", resource, 200, cookie=owner)
            history = details["follow_up_history"]
            self.assertEqual([entry["kind"] for entry in history],
                             ["set", "completed", "rescheduled", "completed", "reopened", "removed"])
            self.assertEqual(history[1]["changed_at"], completed["follow_up_completed_at"])
            self.assertEqual(history[2]["previous_date"], original["follow_up_on"])
            self.assertEqual(history[2]["follow_up_on"], rescheduled["follow_up_on"])
            self.assertEqual(history[-1]["previous_date"], rescheduled["follow_up_on"])
            self.assertIsNone(history[-1]["follow_up_on"])
        finally:
            self.request("DELETE", resource, 204, cookie=owner)


if __name__ == "__main__":
    if os.environ.get("CAREERTRACK_ENV") != "development":
        sys.exit("Use a disposable database and set CAREERTRACK_ENV=development.")
    ApplicationApiTest.origin = urlsplit(
        os.environ.get("CAREERTRACK_TEST_ORIGIN", "http://localhost:3000")
    )
    if ApplicationApiTest.origin.hostname not in {"localhost", "127.0.0.1", "::1"}:
        sys.exit("The API test must run against a local preview.")
    unittest.main()
