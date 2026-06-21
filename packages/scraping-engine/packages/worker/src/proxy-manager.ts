import type { ProxyPolicy } from "../../shared/src/contracts.js";

export interface ProxyDefinition {
  id: string;
  providerGroup: string;
  country?: string;
  url: string;
  healthScore: number;
  coolingDownUntil?: string;
}

export class ProxyManager {
  constructor(private readonly proxies: ProxyDefinition[]) {}

  choose(policy: ProxyPolicy): ProxyDefinition | undefined {
    const now = Date.now();
    const candidates = this.proxies
      .filter((proxy) => proxy.providerGroup === policy.providerGroup)
      .filter((proxy) => !policy.geography || proxy.country === policy.geography)
      .filter((proxy) => !proxy.coolingDownUntil || new Date(proxy.coolingDownUntil).getTime() <= now)
      .sort((left, right) => right.healthScore - left.healthScore);

    return candidates[0];
  }

  degrade(proxyId: string, cooldownMs = 60_000): void {
    const proxy = this.proxies.find((item) => item.id === proxyId);
    if (!proxy) {
      return;
    }
    proxy.healthScore = Math.max(0, proxy.healthScore - 10);
    proxy.coolingDownUntil = new Date(Date.now() + cooldownMs).toISOString();
  }

  improve(proxyId: string): void {
    const proxy = this.proxies.find((item) => item.id === proxyId);
    if (!proxy) {
      return;
    }
    proxy.healthScore = Math.min(100, proxy.healthScore + 2);
    proxy.coolingDownUntil = undefined;
  }
}
