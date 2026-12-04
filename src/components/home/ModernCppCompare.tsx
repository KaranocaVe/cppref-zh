import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { CodeComparison } from '@/components/ui/code-comparison';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

interface ComparisonCase {
  id: string;
  tabLabel: string;
  eraBadge: string;
  filename: string;
  summary: string;
  benefit: string;
  beforeCode: string;
  afterCode: string;
  docLinks: { label: string; slug: string }[];
}

const COMPARISON_CASES: ComparisonCase[] = [
  {
    id: 'ranges',
    tabLabel: '循环 vs std::ranges',
    eraBadge: 'C++20 / C++23',
    filename: 'pipeline.cpp',
    summary: '以惰性管道视图替代手写迭代器循环与临时容器拷贝。',
    benefit: '零中间堆分配 · 声明式组合',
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
      { label: '范围库 (Ranges)', slug: 'cpp/ranges' },
      { label: '算法库 (Algorithms)', slug: 'cpp/algorithm' },
      { label: 'std::views::filter', slug: 'cpp/ranges/filter_view' },
    ],
  },
  {
    id: 'concepts',
    tabLabel: 'SFINAE vs Concepts',
    eraBadge: 'C++20',
    filename: 'constraints.cpp',
    summary: '用可读的编译期概念契约取代晦涩的 enable_if 模板替换失败。',
    benefit: '清晰诊断信息 · 约束偏序重载',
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
      { label: '约束与概念 (Constraints)', slug: 'cpp/language/constraints' },
      { label: '标准概念库 (<concepts>)', slug: 'cpp/concepts' },
    ],
  },
  {
    id: 'print',
    tabLabel: 'printf vs std::print',
    eraBadge: 'C++23',
    filename: 'format_io.cpp',
    summary: '兼具 printf 的紧凑语法与编译期类型安全检查，原生支持 Unicode 输出。',
    benefit: '编译期格式校验 · 零流状态开销',
    beforeCode: `#include <cstdio>
#include <string>

void report(const std::string& name,
            std::size_t count, double ms) {
  // 格式说明符与实参类型失配属未定义行为 // [!code --]
  std::printf("%-10s: %.2f ms (n=%zu)\\n", // [!code --]
              name.c_str(), ms, count); // [!code --]
}`,
    afterCode: `#include <print>
#include <string_view>

void report(std::string_view name,
            std::size_t count, double ms) {
  // 编译期校验占位符类型，直接缓冲写入 // [!code ++]
  std::println("{:<10}: {:.2f} ms (n={})", // [!code ++]
               name, ms, count); // [!code ++]
}`,
    docLinks: [
      { label: 'std::print / println', slug: 'cpp/io/print' },
      { label: '格式化库 (<format>)', slug: 'cpp/utility/format' },
    ],
  },
  {
    id: 'expected',
    tabLabel: '错误码 vs std::expected',
    eraBadge: 'C++23',
    filename: 'error_flow.cpp',
    summary: '告别裸指针输出参数与层层错误码判断，通过单子操作链式组合结果与错误。',
    benefit: '值语义错误处理 · 零异常开销',
    beforeCode: `enum class Err { Empty, BadPort };

Err parse_port(std::string_view s, int* out) { // [!code --]
  if (s.empty()) return Err::Empty; // [!code --]
  int v = decode(s);
  if (v <= 0 || v > 65535) return Err::BadPort; // [!code --]
  *out = v; // [!code --]
  return Err{};
}`,
    afterCode: `#include <expected>
enum class Err { Empty, BadPort };

std::expected<uint16_t, Err> // [!code ++]
parse_port(std::string_view s) {
  if (s.empty()) return std::unexpected{Err::Empty}; // [!code ++]
  int v = decode(s);
  if (v <= 0 || v > 65535)
    return std::unexpected{Err::BadPort}; // [!code ++]
  return static_cast<uint16_t>(v); // [!code ++]
}`,
    docLinks: [
      { label: 'std::expected (<expected>)', slug: 'cpp/utility/expected' },
      { label: 'std::optional (<optional>)', slug: 'cpp/utility/optional' },
    ],
  },
];

export function ModernCppCompare() {
  const [activeId, setActiveId] = useState<string>(COMPARISON_CASES[0].id);
  const current =
    COMPARISON_CASES.find((item) => item.id === activeId) ?? COMPARISON_CASES[0];

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      {/* Top tab strip */}
      <div className="flex flex-col gap-3 border-b border-border bg-muted/35 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div
          role="tablist"
          aria-label="现代 C++ 语法演进对比主题"
          className="flex flex-wrap items-center gap-1.5"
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
                  'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                  active
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'bg-background/80 text-muted-foreground ring-1 ring-border hover:bg-secondary hover:text-foreground',
                )}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
            {current.eraBadge}
          </span>
          <span className="hidden items-center gap-1 text-muted-foreground md:inline-flex">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            {current.benefit}
          </span>
        </div>
      </div>

      {/* Comparison viewport */}
      <div className="p-4 sm:p-6">
        <p className="mb-4 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {current.summary}
        </p>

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

      {/* Footer doc links */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/25 px-4 py-3 sm:px-6">
        <span className="text-[11px] font-medium text-muted-foreground">
          相关 ISO 中文规范词条：
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {current.docLinks.map((doc) => (
            <Link
              key={doc.slug}
              to={slugToRoute(doc.slug)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              <span>{doc.label}</span>
              <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
