"""Exercise application routes against a disposable local CareerTrack instance."""

import http.client
import json
import os
import sys
import unittest
from urllib.parse import urlsplit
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
        finally:
            self.request("DELETE", resource, 204, cookie=owner)
        self.request("GET", resource, 404, cookie=owner)
        self.request("DELETE", resource, 404, cookie=owner)
        rows, _ = self.request("GET", collection, 200, cookie=owner)
        self.assertEqual(rows, [])


if __name__ == "__main__":
    if os.environ.get("CAREERTRACK_ENV") != "development":
        sys.exit("Use a disposable database and set CAREERTRACK_ENV=development.")
    ApplicationApiTest.origin = urlsplit(
        os.environ.get("CAREERTRACK_TEST_ORIGIN", "http://localhost:3000")
    )
    if ApplicationApiTest.origin.hostname not in {"localhost", "127.0.0.1", "::1"}:
        sys.exit("The API test must run against a local preview.")
    unittest.main()
