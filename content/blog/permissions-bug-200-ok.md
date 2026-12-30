---
title: The permissions bug that returns 200 OK
description: One customer reads another customer's invoice, and nothing in the logs looks wrong. Here's the bug, the one-line fix, and the test that keeps it fixed.
date: 2026-12-30
---

When login breaks, you usually hear about it within minutes. When permissions break, you might not hear about it for months.

Here's a small example. Ana works at Acme. She's logged in, and she asks for an invoice:

```bash
curl -i -H "Authorization: Bearer ana-token" localhost:8080/invoices/1002
```

```text
HTTP/1.1 200 OK

{"id":"1002","tenant":"globex","total":"$9,900"}
```

Valid login, no errors, 200 OK. It's also a data leak, because invoice 1002 belongs to Globex, a different customer.

## Two questions, and we only asked one

This is the handler, slightly shortened:

```go
user, ok := users[token]
if !ok {
	http.Error(w, "please log in", http.StatusUnauthorized)
	return
}

invoice, ok := invoices[r.PathValue("id")]
if !ok {
	http.Error(w, "not found", http.StatusNotFound)
	return
}
json.NewEncoder(w).Encode(invoice)
```

The first check asks "are you logged in?" That's authentication, and it works.

Nobody asks "is this yours?" That's authorization, and it's missing. All Ana had to do was change 1001 to 1002. The usual name for this is IDOR, short for insecure direct object reference.

Hiding the link in the interface doesn't help. Ana never needed the interface.

## Why nobody notices

In one of my past roles, the login flow already existed, and my part was deciding who could see and change what. The hard part about that work is that the bugs are quiet.

A bug that blocks the right person gets reported quickly, because someone can't do their job. A bug that lets the wrong person in looks like success. The page loads, the log shows a normal request, and most monitoring counts it as one more happy customer.

So you can't wait for a complaint. You have to go looking.

## Write the test that should fail

Most of us test that the right person gets in. The more valuable test is that the wrong person doesn't:

```go
{"own invoice", "ana-token", "1001", 200},
{"another tenant's invoice", "ana-token", "1002", 404},
{"not logged in", "", "1001", 401},
```

Before the fix, the middle one fails:

```text
--- FAIL: TestGetInvoice/another_tenant's_invoice
    got 200, want 404
```

## The fix

```go
if !ok || invoice.Tenant != user.Tenant {
	http.Error(w, "not found", http.StatusNotFound)
	return
}
```

If the invoice doesn't exist, or it isn't yours, you get the same answer. I return 404 instead of 403 so Ana can't learn which invoice numbers are real.

## In a real system

One line fixes one endpoint. It doesn't help with the next endpoint, written by someone in a hurry. For that:

1. **Put the tenant in the query.** `WHERE id = $1 AND tenant_id = $2` means another customer's row never comes back at all.
2. **Let the database back you up.** PostgreSQL's row-level security can enforce the same rule even when a query forgets it.
3. **Add a "wrong customer" test** for every endpoint that takes an ID.

## Try it on your own app

Pick one endpoint, log in as one customer, and change the ID to something that belongs to another. Only do this on a system you're allowed to test.

If you get a 404, good. If you get a 200, you've just found the quiet kind of bug.

You can [download the demo](/downloads/permissions-demo.zip) and run it yourself. It needs Go 1.24 or later.
