import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { CodeComparison } from '@/components/ui/code-comparison';
import { HyperText } from '@/components/ui/hyper-text';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

interface ComparisonCase {
  id: string;
  tabLabel: string;
  standardNote: string;
  filename: string;
  beforeCode: string;
  afterCode: string;
  docLinks: { label: string; slug: string }[];
}

const COMPARISON_CASES: ComparisonCase[] = [
  {
    id: 'ranges',
    tabLabel: 'Ranges',
    standardNote: 'C++20 / C++23 · <ranges>',
    filename: 'pipeline.cpp',
    beforeCode: `#include <algorithm>
#include <vector>

std::vector<int> top_even_sq(const std::vector<int>& v) {
  std::vector<int> tmp; // [!code --]
  for (auto it = v.begin(); it != v.end(); ++it) { // [!code --]
    if (*it % 2 == 0) {
      tmp.push_back((*it) * (*it)); // [!code --]
    }
  }
  if (tmp.size() > 5) tmp.resize(5); // [!code --]
  return tmp;
}`,
    afterCode: `#include <ranges>
#include <vector>
namespace views = std::views;

auto top_even_sq(const std::vector<int>& v) {
  return v
    | views::filter([](int x) { return x % 2 == 0; }) // [!code ++]
    | views::transform([](int x) { return x * x; }) // [!code ++]
    | views::take(5) // [!code ++]
    | std::ranges::to<std::vector>(); // [!code ++]
}`,
    docLinks: [
      { label: 'std::ranges', slug: 'cpp/ranges' },
      { label: 'std::views::filter', slug: 'cpp/ranges/filter_view' },
      { label: 'std::ranges::to', slug: 'cpp/ranges/to' },
    ],
  },
  {
    id: 'concepts',
    tabLabel: 'Concepts',
    standardNote: 'C++20 · <concepts>',
    filename: 'constraints.cpp',
    beforeCode: `#include <type_traits>

template <
  typename T,
  typename = std::enable_if_t< // [!code --]
    std::is_integral_v<T> || // [!code --]
    std::is_floating_point_v<T>> // [!code --]
>
T clamp_zero(T x) {
  return x < T{0} ? T{0} : x;
}`,
    afterCode: `#include <concepts>

template <typename T>
concept Numeric = // [!code ++]
  std::integral<T> || std::floating_point<T>; // [!code ++]

template <Numeric T> // [!code ++]
constexpr T clamp_zero(T x) noexcept { // [!code ++]
  return x < T{0} ? T{0} : x;
}`,
    docLinks: [
      { label: '约束与概念', slug: 'cpp/language/constraints' },
      { label: '<concepts>', slug: 'cpp/concepts' },
    ],
  },
  {
    id: 'print',
    tabLabel: 'std::print',
    standardNote: 'C++23 · <print>',
    filename: 'format_io.cpp',
    beforeCode: `#include <cstdio>
#include <string>

void report(const std::string& name,
            std::size_t count, double ms) {
  std::printf("%-10s: %.2f ms (n=%zu)\\n", // [!code --]
              name.c_str(), ms, count); // [!code --]
}`,
    afterCode: `#include <print>
#include <string_view>

void report(std::string_view name,
            std::size_t count, double ms) {
  std::println("{:<10}: {:.2f} ms (n={})", // [!code ++]
               name, ms, count); // [!code ++]
}`,
    docLinks: [
      { label: 'std::print', slug: 'cpp/io/print' },
      { label: 'std::format', slug: 'cpp/utility/format' },
    ],
  },
  {
    id: 'expected',
    tabLabel: 'std::expected',
    standardNote: 'C++23 · <expected>',
    filename: 'error_flow.cpp',
    beforeCode: `#include <string_view>

enum class Err { Empty, BadPort };

Err parse_port(std::string_view s, int* out) { // [!code --]
  if (s.empty()) return Err::Empty; // [!code --]
  int v = decode(s);
  if (v <= 0 || v > 65535) return Err::BadPort; // [!code --]
  *out = v; // [!code --]
  return Err{};
}`,
    afterCode: `#include <cstdint>
#include <expected>
#include <string_view>

enum class Err { Empty, BadPort };

std::expected<std::uint16_t, Err> // [!code ++]
parse_port(std::string_view s) {
  if (s.empty()) return std::unexpected{Err::Empty}; // [!code ++]
  int v = decode(s);
  if (v <= 0 || v > 65535)
    return std::unexpected{Err::BadPort}; // [!code ++]
  return static_cast<std::uint16_t>(v); // [!code ++]
}`,
    docLinks: [
      { label: 'std::expected', slug: 'cpp/utility/expected' },
      { label: 'std::optional', slug: 'cpp/utility/optional' },
    ],
  },
];

export function ModernCppCompare() {
  const [activeId, setActiveId] = useState<string>(COMPARISON_CASES[0].id);
  const current =
    COMPARISON_CASES.find((item) => item.id === activeId) ?? COMPARISON_CASES[0];

  return (
    <div>
      {/* Quiet 1-row header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-tight text-foreground">
          现代 C++ 写法对照
        </h2>

        <div
          role="tablist"
          aria-label="现代 C++ 写法对照主题"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border/80 bg-muted/45 p-0.5"
        >
          {COMPARISON_CASES.map((item) => {
            const active = item.id === current.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(item.id)}
                className={cn(
                  'cursor-pointer rounded-md px-2.5 py-1 font-mono text-xs transition-colors',
                  active
                    ? 'bg-background font-medium text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Direct Magic UI CodeComparison (no outer card wrapper) */}
      <div className="[&>div]:max-w-none">
        <CodeComparison
          key={current.id}
          beforeCode={current.beforeCode}
          afterCode={current.afterCode}
          language="cpp"
          filename={current.filename}
          lightTheme="github-light"
          darkTheme="github-dark"
        />
      </div>

      {/* Minimal 1-line footer strip with direct doc links */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <HyperText
          key={current.id}
          as="span"
          duration={360}
          animateOnHover={true}
          className="py-0 font-mono text-[11.5px] font-normal text-muted-foreground"
        >
          {current.standardNote}
        </HyperText>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {current.docLinks.map((doc) => (
            <Link
              key={doc.slug}
              to={slugToRoute(doc.slug)}
              className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>{doc.label}</span>
              <ArrowUpRight className="h-3 w-3 opacity-65" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
