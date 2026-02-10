export interface FilterMatcher {
	pattern: string
	regex: RegExp
	specificity: number
}

/**
 * Parse DEBUG env var into filter matchers
 * @param debug DEBUG env var value (e.g., "foo:bar,baz:*")
 */
export function parseDebugEnv(debug: string | undefined): FilterMatcher[] {
	if (!debug) return []

	return debug
		.split(/[\s,]+/)
		.filter(Boolean)
		.map((pattern) => {
			const isNegation = pattern.startsWith("-")
			const cleanPattern = isNegation ? pattern.slice(1) : pattern
			const specificity = calculateSpecificity(cleanPattern)
			const regex = patternToRegex(cleanPattern)

			return {
				pattern,
				regex,
				specificity,
			}
		})
		.sort((a, b) => b.specificity - a.specificity)
}

/**
 * Calculate specificity of a pattern - more specific patterns win
 * Specificity is based on number of colon-separated parts and absence of wildcards
 */
function calculateSpecificity(pattern: string): number {
	const parts = pattern.split(":")
	let score = parts.length * 10

	if (!pattern.includes("*")) {
		score += 5
	}

	if (pattern === "*") {
		score = 0
	}

	return score
}

/**
 * Convert debug-style pattern to regex
 * Supports: *, foo:*, foo:bar, foo:bar:*
 */
function patternToRegex(pattern: string): RegExp {
	const escaped = pattern
		.replace(/[.+?^${}()|[\]\\]/g, "\\$&")
		.replace(/\*/g, ".*")

	return new RegExp(`^${escaped}$`)
}

/**
 * Check if a name matches the DEBUG filters
 * Returns true if logging should be enabled for this name
 */
export function matchesFilter(name: string, matchers: FilterMatcher[]): boolean {
	if (matchers.length === 0) {
		return true
	}

	let matched = false
	let matchedSpecificity = -1

	for (const matcher of matchers) {
		const isNegation = matcher.pattern.startsWith("-")
		const matches = matcher.regex.test(name)

		if (matches && matcher.specificity > matchedSpecificity) {
			matched = !isNegation
			matchedSpecificity = matcher.specificity
		}
	}

	return matched
}

/**
 * Get the minimum log level for a name based on DEBUG filters
 *
 * DEBUG filtering should increase verbosity for matched namespaces,
 * not create an allowlist that silences errors for non-matched namespaces.
 *
 * Logic:
 * - No DEBUG set = use base level (default "info")
 * - Matched pattern = verbose ("trace")
 * - Not matched = normal level (not silent!)
 *
 * @param name Logger name (e.g., "app:db:query")
 * @param matchers Parsed DEBUG patterns
 * @param defaultLevel Base level for non-matching namespaces (default "info")
 * @returns Log level ("trace" for matched, defaultLevel for unmatched)
 */
export function getLevelForName(
	name: string,
	matchers: FilterMatcher[],
	defaultLevel: string = "info"
): string {
	if (matchers.length === 0) {
		return defaultLevel
	}
	if (matchesFilter(name, matchers)) {
		return "trace"
	}
	return defaultLevel
}
