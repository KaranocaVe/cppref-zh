/**
 * Resolves relevant Chinese cppreference documentation slugs for each entry
 * in bilingual_glossary.html using curated C++ standard grammar/concept rules
 * plus exact/fuzzy lookup against all 6,734 indexed pages.
 */

const CURATED_RULES = [
  [/\babstract class\b/i, ['cpp/language/abstract_class']],
  [/\babstract[- ]?(pack[- ]?)?declarator\b/i, ['cpp/language/declarations']],
  [/\baccess[- ]?(specifier|control|check)?\b/i, ['cpp/language/access']],
  [/\b(acquire|release|consume|relaxed|seq_cst|memory order)\b/i, ['cpp/atomic/memory_order', 'cpp/language/memory_model']],
  [/\bactive handler\b/i, ['cpp/language/try_catch', 'cpp/language/exceptions']],
  [/\bactive member\b/i, ['cpp/language/union']],
  [/\b(addition|additive|multiplicative|shift|bitwise|arithmetic|unary|binary|assignment|comparison|logical|relational|equality|compound assignment|increment|decrement)\b.*\b(operator|expression)\b/i, ['cpp/language/expressions', 'cpp/language/operator_arithmetic']],
  [/\baddress[- ]?of\b/i, ['cpp/language/operator_member_access']],
  [/\b(adl|argument[- ]dependent lookup)\b/i, ['cpp/language/adl']],
  [/\baggregate initialization\b/i, ['cpp/language/aggregate_initialization']],
  [/\baggregate\b/i, ['cpp/language/aggregate_initialization']],
  [/\balgorithm\b/i, ['cpp/algorithm']],
  [/\balias([- ]declaration|-template| template)?\b/i, ['cpp/language/type_alias']],
  [/\balign(ment|as|of)?\b/i, ['cpp/language/object', 'cpp/language/alignas']],
  [/\ballocator\b/i, ['cpp/named_req/Allocator', 'cpp/memory/allocator']],
  [/\bargument\b|\bparameter\b/i, ['cpp/language/functions']],
  [/\barray\b/i, ['cpp/language/array', 'cpp/container/array']],
  [/\bassertion\b|\bstatic_assert\b/i, ['cpp/language/static_assert']],
  [/\batomic\b/i, ['cpp/atomic/atomic', 'cpp/language/memory_model']],
  [/\battribute\b/i, ['cpp/language/attributes']],
  [/\bauto\b/i, ['cpp/language/auto']],
  [/\bbase class\b|\bderived class\b|\binheritance\b/i, ['cpp/language/derived_class']],
  [/\bbit[- ]?field\b/i, ['cpp/language/bit_field']],
  [/\bblock\b|\bcompound[- ]statement\b/i, ['cpp/language/statements']],
  [/\bboolean\b|\bintegral\b|\bfloating[- ]point\b|\bfundamental type\b|\bscalar\b|\bcompound type\b/i, ['cpp/language/types', 'cpp/language/type']],
  [/\bbrace[- ]or[- ]equal|braced[- ]init|list[- ]init/i, ['cpp/language/list_initialization']],
  [/\bcast\b|\bstatic_cast\b|\bdynamic_cast\b|\breinterpret_cast\b|\bconst_cast\b/i, ['cpp/language/explicit_cast']],
  [/\bcatch\b|\btry\b|\bthrow\b|\bexception\b|\bunwind/i, ['cpp/language/exceptions']],
  [/\bchar(acter)?\b|\bstring literal\b|\bencoding\b/i, ['cpp/language/string_literal', 'cpp/language/charset']],
  [/\bclass\b|\bstruct\b|\bmember\b/i, ['cpp/language/classes']],
  [/\bcomment\b/i, ['cpp/comment']],
  [/\bconcept\b|\bconstraint\b|\brequires\b/i, ['cpp/language/constraints', 'cpp/concepts']],
  [/\bconst(ant)? expression\b|\bconstexpr\b|\bconsteval\b|\bconstinit\b/i, ['cpp/language/constant_expression', 'cpp/language/constexpr']],
  [/\bconstructor\b|\bctor\b/i, ['cpp/language/constructor']],
  [/\bcontainer\b/i, ['cpp/container']],
  [/\bcontract\b/i, ['cpp/language/contracts']],
  [/\bconversion\b|\bimplicit\b|\bexplicit\b/i, ['cpp/language/implicit_conversion']],
  [/\bcopy[- ]?elision\b|\bnrvo\b|\brvo\b/i, ['cpp/language/copy_elision']],
  [/\bcopy[- ]?(constructor|assignment|initialization)\b/i, ['cpp/language/copy_constructor']],
  [/\bcoroutine\b|\bco_await\b|\bco_yield\b|\bco_return\b/i, ['cpp/language/coroutines']],
  [/\bcv[- ]?qualifier\b|\bconst\b|\bvolatile\b/i, ['cpp/language/cv']],
  [/\bdata race\b|\bhappens[- ]before\b|\bsynchronizes[- ]with\b|\bsequenced\b|\bmemory location\b|\bmemory model\b/i, ['cpp/language/memory_model']],
  [/\bdecltype\b/i, ['cpp/language/decltype']],
  [/\bdeclar(ator|ation)\b/i, ['cpp/language/declarations']],
  [/\bdefault[- ]?(argument|constructor|initialization|member)\b/i, ['cpp/language/default_initialization', 'cpp/language/default_arguments']],
  [/\bdefinition\b|\bodr\b|\bone definition\b/i, ['cpp/language/definition']],
  [/\bdelete\b/i, ['cpp/language/delete']],
  [/\bdependent name\b|\btwo[- ]phase\b/i, ['cpp/language/dependent_name']],
  [/\bdestructor\b/i, ['cpp/language/destructor']],
  [/\bdirect[- ]?initialization\b/i, ['cpp/language/direct_initialization']],
  [/\bdiscarded[- ]?value\b|\bunevaluated\b/i, ['cpp/language/expressions']],
  [/\bdynamic type\b|\bstatic type\b|\brtti\b|\btypeid\b/i, ['cpp/language/typeid', 'cpp/language/type']],
  [/\belaborated[- ]?type\b/i, ['cpp/language/elaborated_type_specifier']],
  [/\benum(eration|erator)?\b/i, ['cpp/language/enum']],
  [/\bevaluation\b|\border of evaluation\b|\bside effect\b|\bvalue computation\b/i, ['cpp/language/eval_order']],
  [/\bexpression\b/i, ['cpp/language/expressions']],
  [/\bfold[- ]?expression\b/i, ['cpp/language/fold']],
  [/\bfor\b|\bwhile\b|\bdo\b|\bswitch\b|\bif\b|\bgoto\b|\bbreak\b|\bcontinue\b|\bloop\b|\biteration\b|\bselection\b|\bjump\b/i, ['cpp/language/statements']],
  [/\bfriend\b/i, ['cpp/language/friend']],
  [/\bfunction object\b|\bcallable\b|\bfunctor\b|\binvocable\b/i, ['cpp/named_req/FunctionObject', 'cpp/utility/functional']],
  [/\bfunction\b/i, ['cpp/language/functions']],
  [/\b(glvalue|lvalue|prvalue|rvalue|xvalue|value category)\b/i, ['cpp/language/value_category']],
  [/\bheader\b|\binclude\b/i, ['cpp/header', 'cpp/preprocessor/include']],
  [/\bidentifier\b|\bname\b/i, ['cpp/language/identifiers']],
  [/\bill[- ]?formed\b|\bwell[- ]?formed\b|\bundefined behavior\b|\bunspecified\b|\bimplementation[- ]defined\b|\bdiagnostic\b/i, ['cpp/language/ub']],
  [/\binitializ(ation|er)\b/i, ['cpp/language/initialization']],
  [/\binline\b/i, ['cpp/language/inline']],
  [/\binstantiation\b/i, ['cpp/language/class_template', 'cpp/language/function_template']],
  [/\biterator\b/i, ['cpp/iterator']],
  [/\bkeyword\b/i, ['cpp/keyword']],
  [/\blambda\b|\bclosure\b|\bcapture\b/i, ['cpp/language/lambda']],
  [/\blexical\b|\btoken\b|\bphase\b|\btranslation\b/i, ['cpp/language/translation_phases']],
  [/\blifetime\b/i, ['cpp/language/lifetime']],
  [/\blinkage\b|\bstorage duration\b|\bthread[- ]local\b/i, ['cpp/language/storage_duration']],
  [/\bliteral\b/i, ['cpp/language/integer_literal', 'cpp/language/expressions']],
  [/\blookup\b|\bqualified\b|\bunqualified\b/i, ['cpp/language/lookup']],
  [/\bmacro\b|\bpreprocess/i, ['cpp/preprocessor/replace', 'cpp/preprocessor']],
  [/\bmain\b/i, ['cpp/language/main_function']],
  [/\bmodule\b|\bimport\b|\bexport\b/i, ['cpp/language/modules']],
  [/\bmove[- ]?(constructor|assignment|semantics)?\b/i, ['cpp/language/move_constructor', 'cpp/utility/move']],
  [/\bmutable\b/i, ['cpp/language/cv']],
  [/\bnamespace\b/i, ['cpp/language/namespace']],
  [/\bnew[- ]?(expression|operator)?\b/i, ['cpp/language/new']],
  [/\bnoexcept\b/i, ['cpp/language/noexcept_spec', 'cpp/language/noexcept']],
  [/\bnull pointer\b|\bnullptr\b/i, ['cpp/language/nullptr', 'cpp/language/pointer']],
  [/\bobject\b|\bsubobject\b|\bcomplete object\b|\blayout\b|\bpadding\b/i, ['cpp/language/object']],
  [/\boperator\b/i, ['cpp/language/operators']],
  [/\boverload\b/i, ['cpp/language/overload_resolution']],
  [/\boverride\b|\bfinal\b|\bvirtual\b|\bpolymorph/i, ['cpp/language/virtual']],
  [/\bpack\b|\bvariadic\b/i, ['cpp/language/parameter_pack']],
  [/\bpointer\b/i, ['cpp/language/pointer']],
  [/\bpod\b|\btrivial\b|\bstandard[- ]layout\b/i, ['cpp/named_req/TrivialType', 'cpp/language/classes']],
  [/\brange\b|\bview\b|\bsentinel\b/i, ['cpp/ranges']],
  [/\breference\b|\bforwarding reference\b/i, ['cpp/language/reference']],
  [/\breturn\b/i, ['cpp/language/return']],
  [/\bscope\b|\bdeclarative region\b/i, ['cpp/language/scope']],
  [/\bsfinae\b|\bsubstitution\b/i, ['cpp/language/sfinae']],
  [/\bsizeof\b/i, ['cpp/language/sizeof']],
  [/\bspecialization\b|\bpartial specialization\b/i, ['cpp/language/template_specialization']],
  [/\bstatement\b/i, ['cpp/language/statements']],
  [/\bstructured binding\b/i, ['cpp/language/structured_binding']],
  [/\btemplate\b|\bdeduction\b/i, ['cpp/language/templates']],
  [/\btemporary\b|\bmaterialization\b/i, ['cpp/language/implicit_conversion', 'cpp/language/lifetime']],
  [/\bthis\b/i, ['cpp/language/this']],
  [/\bthread\b|\bmutex\b|\block\b|\bdeadlock\b|\bconcurrency\b/i, ['cpp/thread']],
  [/\btype\b|\btypedef\b|\btypename\b/i, ['cpp/language/type']],
  [/\bunion\b/i, ['cpp/language/union']],
  [/\busing\b/i, ['cpp/language/using_declaration']],
  [/\bvalue[- ]?initialization\b|\bzero[- ]?initialization\b/i, ['cpp/language/value_initialization', 'cpp/language/zero_initialization']],
  [/\bvariable\b/i, ['cpp/language/declarations']],
];

/**
 * Enrich an array of GlossaryTerm entries in-place with verified `links: { label, enLabel?, slug }[]`
 * against the built Chinese & English searchIndex entries.
 */
export function attachGlossaryLinks(glossary, zhSearchIndex, enSearchIndex = []) {
  const bySlug = new Map();
  const enBySlug = new Map();
  const byExactTitle = new Map();
  const byLastSeg = new Map();

  for (const e of enSearchIndex) {
    enBySlug.set(e.s, e);
  }

  for (const e of zhSearchIndex) {
    bySlug.set(e.s, e);
    const tKey = e.t.toLowerCase().trim();
    if (!byExactTitle.has(tKey) || e.s.length < byExactTitle.get(tKey).s.length) {
      byExactTitle.set(tKey, e);
    }
    if (e.l === 'cpp') {
      const seg = e.s.split('/').pop().toLowerCase().replace(/_/g, ' ');
      const existing = byLastSeg.get(seg);
      if (
        !existing ||
        (e.c === 'language' && existing.c !== 'language') ||
        (e.c === existing.c && e.s.length < existing.s.length)
      ) {
        byLastSeg.set(seg, e);
      }
    }
  }

  let linkedCount = 0;

  for (const term of glossary) {
    const foundSlugs = [];
    const pushSlug = (slug) => {
      if (!slug || !bySlug.has(slug) || foundSlugs.includes(slug)) return;
      foundSlugs.push(slug);
    };

    const enRaw = (term.en || '').trim();
    const enNorm = enRaw.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ');
    const zhNorm = (term.zh || '').toLowerCase().trim();

    // 1. Direct exact title or slug segment match
    for (const key of [enRaw.toLowerCase(), enNorm, zhNorm]) {
      if (!key) continue;
      if (byExactTitle.has(key)) pushSlug(byExactTitle.get(key).s);
      if (byLastSeg.has(key)) pushSlug(byLastSeg.get(key).s);
    }

    // 2. Curated C++ ISO grammar & concept rules
    const combined = `${enRaw} ${term.explanation || ''}`;
    for (const [pattern, slugs] of CURATED_RULES) {
      if (foundSlugs.length >= 2) break;
      if (pattern.test(enRaw) || pattern.test(enNorm)) {
        for (const s of slugs) pushSlug(s);
      }
    }
    if (foundSlugs.length === 0) {
      for (const [pattern, slugs] of CURATED_RULES) {
        if (foundSlugs.length >= 2) break;
        if (pattern.test(combined)) {
          for (const s of slugs) pushSlug(s);
        }
      }
    }

    // 3. Single Chinese core term match inside language/named_req pages
    if (foundSlugs.length === 0 && zhNorm.length >= 2) {
      const zhParts = zhNorm.split(/[、，,/\s（）()]+/).filter((p) => p.length >= 2);
      for (const part of zhParts) {
        if (byExactTitle.has(part)) {
          pushSlug(byExactTitle.get(part).s);
          break;
        }
      }
    }

    if (foundSlugs.length > 0) {
      linkedCount++;
      term.links = foundSlugs.slice(0, 3).map((slug) => {
        const enHit = enBySlug.get(slug);
        return {
          slug,
          label: bySlug.get(slug).t,
          ...(enHit ? { enLabel: enHit.t } : {}),
        };
      });
    }
  }

  return linkedCount;
}
