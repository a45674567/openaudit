import test from "node:test";
import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { makeAuthorizer } from "../server/access.mjs";

test("OIDC checks signature, issuer, audience, time and configured subject with local test keys", async () => {
  const issuer = "https://identity.example.test",
    audience = "openaudit",
    sub = "employee-1";
  const account = { name: "Jamie", role: "reviewer", sub };
  const config = { users: [account], issuer, audience, jwks: issuer + "/keys" };
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const other = await generateKeyPair("ES256");
  const jwk = await exportJWK(publicKey);
  const verify = makeAuthorizer(config, () =>
    createLocalJWKSet({ keys: [jwk] }),
  );
  const now = Math.floor(Date.now() / 1000);
  const sign = async (props: object, signer = privateKey) =>
    "Bearer " +
    (await new SignJWT({
      iss: issuer,
      aud: audience,
      sub,
      exp: now + 300,
      ...props,
    })
      .setProtectedHeader({ alg: "ES256" })
      .sign(signer));
  assert.deepEqual(await verify(await sign({})), account);
  const passkeyAcr = "urn:test:webauthn";
  const strong = makeAuthorizer({ ...config, passkeyAcr }, () =>
    createLocalJWKSet({ keys: [jwk] }),
  );
  assert.equal(await strong(await sign({})), undefined);
  assert.equal(await strong(await sign({ acr: "pwd" })), undefined);
  assert.deepEqual(await strong(await sign({ acr: passkeyAcr })), account);
  const { configuration } = await import("../server/configuration.mjs");
  assert.throws(() => configuration({ AUDIT_PASSKEY_ACR: passkeyAcr }), /OIDC/);
  for (const override of [
    { iss: issuer + "/other" },
    { aud: "other" },
    { sub: "unknown" },
    { exp: now - 1 },
    { exp: undefined },
    { nbf: now + 600 },
  ])
    assert.equal(await verify(await sign(override)), undefined);
  assert.equal(await verify(await sign({}, other.privateKey)), undefined);
  assert.equal(await verify("Bearer "), undefined);
});

test("static credentials map exactly to accounts", async () => {
  const users = [
    { name: "Alex", token: "one" },
    { name: "Taylor", token: "two" },
  ];
  const verify = makeAuthorizer({ users });
  assert.equal(await verify("Bearer two"), users[1]);
  for (const value of [
    "",
    "Bearer",
    "Basic two",
    "Bearer one ",
    "Bearer ONE",
    "Bearer two, Bearer one",
  ])
    assert.equal(await verify(value), undefined);
});
