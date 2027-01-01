FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --no-audit
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist dist/
COPY --from=build /app/node_modules/zod node_modules/zod/
COPY --from=build /app/node_modules/jose node_modules/jose/
COPY --from=build /app/node_modules/postgres node_modules/postgres/
COPY --chown=node:node src/comparative-review.ts src/digital-review.ts src/digital-check.ts src/digital.ts src/intake.ts src/extraction.ts src/rollover.ts src/financial.ts src/specialist-tests.ts src/specialist-review.ts src/disclosure-impact.ts src/disclosures.ts src/returned.ts src/verification.ts src/accounts.ts src/workbench-links.ts src/designer.ts src/methods.ts src/programme.ts src/methodology.ts src/format.ts src/pilot.ts src/settlement.ts src/core.ts src/filing-schema.ts src/filing.ts src/firm.ts src/quality.ts src/audit.ts src/standards.ts src/materiality.ts src/group.ts src/organisation.ts src/group-statements.ts src/related.ts src/representations.ts src/laws.ts src/contracts.ts src/claims.ts src/governance.ts src/procedures.ts src/assessment.ts src/estimates.ts src/other-information.ts src/kam.ts src/reporting.ts src/closing.ts src/balance.ts src/risk.ts src/leads.ts src/confirmations.ts src/misstatements.ts src/sampling.ts src/bytes.ts src/
COPY --chown=node:node server.mjs backup.mjs ./
COPY --chown=node:node server/*.mjs server/
RUN mkdir /data && chown node /data
USER node
# Check the runtime module graph without opening a database or network port.
RUN node server.mjs --version
ENV HOST=0.0.0.0 AUDIT_DB=/data/audit.sqlite
EXPOSE 4173
CMD ["node","server.mjs"]
