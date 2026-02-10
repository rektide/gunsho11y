export interface FilterMatcher {
	pattern: string
	regex: RegExp
	specificity: number
	level?: string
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
			const withoutNegation = isNegation ? pattern.slice(1) : pattern

			// Parse optional level: "pattern|level"
			const pipeIndex = withoutNegation.lastIndexOf("|")
			const hasLevel = pipeIndex !== -1
			const cleanPattern = hasLevel ? withoutNegation.slice(0, pipeIndex) : withoutNegation
			const level = hasLevel ? withoutNegation.slice(pipeIndex + 1) : undefined

			const specificity = calculateSpecificity(cleanPattern)
			const regex = patternToRegex(cleanPattern)

			return {
				pattern: isNegation ? `-${cleanPattern}` : cleanPattern,
				regex,
				specificity,
				level,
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
 * - Matched pattern with level (e.g., "app:*|debug") = use specified level
 * - Matched pattern without level = verbose ("trace")
 * - Not matched = normal level (not silent!)
 *
 * @param name Logger name (e.g., "app:db:query")
 * @param matchers Parsed DEBUG patterns
 * @param defaultLevel Base level for non-matching namespaces (default "info")
 * @returns Log level (specified level, "trace" for matched without level, defaultLevel for unmatched)
 */
export function getLevelForName(
	name: string,
	matchers: FilterMatcher[],
	defaultLevel: string = "info"
): string {
	if (matchers.length === 0) {
		return defaultLevel
	}

	const match = getMatchingFilter(name, matchers)
	if (!match) {
		return defaultLevel
	}

	return match.level ?? "trace"
}

/**
 * Find the most specific matching filter for a name
 * @returns The matching FilterMatcher, or undefined if no match (or negation wins)
 */
export function getMatchingFilter(name: string, matchers: FilterMatcher[]): FilterMatcher | undefined {
	if (matchers.length === 0) {
		return undefined
	}

	let bestMatch: FilterMatcher | undefined
	let matchedSpecificity = -1

	for (const matcher of matchers) {
		const isNegation = matcher.pattern.startsWith("-")
		const matches = matcher.regex.test(name)

		if (matches && matcher.specificity > matchedSpecificity) {
			bestMatch = isNegation ? undefined : matcher
			matchedSpecificity = matcher.specificity
		}
	}

	return bestMatch
}
