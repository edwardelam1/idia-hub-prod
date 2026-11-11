export function MarketplaceConsumptionGuide() {
  return (
    <section aria-label="Marketplace consumption" className="space-y-3 border-y border-border py-4 min-w-0">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">Same resource. Same unit price.</h3>
        <p className="text-xs text-muted-foreground">
          Subscriptions determine access and included credits, not a surcharge on identical resources. Buying more data
          or running more sessions increases total consumption; upgrading alone does not increase the unit price.
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 text-xs">
        <div>
          <dt className="font-medium">Feature Feeds · 5.00 credits / topic-hour</dt>
          <dd className="mt-1 text-muted-foreground">
            Analyst, Professional and Enterprise pay the same rate. One topic for one hour costs 5 credits; two topics cost
            10 credits. Reconnects reuse unexpired access across the Hub and API; no automatic renewal.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Trust Verification · organization rate / authorized target</dt>
          <dd className="mt-1 text-muted-foreground">
            Default 2.50 credits per authorized match. Denied targets are not billed. C-suite sets each business's
            provisioned rate, independently of subscription tier.
          </dd>
        </div>
        <div>
          <dt className="font-medium">The Vulture · organization rate / intake batch</dt>
          <dd className="mt-1 text-muted-foreground">
            Default 50.00 credits per batch. Requires independent business provisioning; the organization's rate applies, not
            a tier multiplier.
          </dd>
        </div>
        <div>
          <dt className="font-medium">MCP · underlying tool consumption</dt>
          <dd className="mt-1 text-muted-foreground">
            Best Friend chat is 1.00 credits per turn. Vault note read, search and append have no Synapse Credit charge.
            Synapse data execution uses its server-calculated resource charge; there is no universal MCP
            credits-per-call rate.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Read & audit API calls · 0 credits</dt>
          <dd className="mt-1 text-muted-foreground">
            Provision status, balance, receipt history and proof verification do not deduct credits. Feed latest/stream
            access uses the paid topic-hour, not a separate per-packet fee.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Eligibility & limits remain separate</dt>
          <dd className="mt-1 text-muted-foreground">
            Existing subscription access and business provisioning still apply. The live Protocol API limit remains 120
            requests per minute per key; a subscription upgrade does not currently change that limit.
          </dd>
        </div>
      </dl>
    </section>
  );
}
