#!/usr/bin/env ruby
# frozen_string_literal: true
#
# 태그·카테고리 목록 페이지를 검색엔진 색인 대상에서 제외한다.
#
# 배경: jekyll-archives가 태그마다 페이지를 하나씩 만들어서, 사이트맵의
# 대부분이 "글 1개만 걸린 목록 페이지"로 채워진다(실측: 135개 중 92개).
# 신생 사이트는 크롤 예산이 적어서, 이 저가치 URL이 실제 글보다 먼저
# 예산을 잡아먹는다.
#
# 조치: 생성된 개별 태그·카테고리 페이지에
#   1) sitemap: false  → sitemap.xml에서 제외
#   2) <meta name="robots" content="noindex, follow"> → 색인 제외.
#      단 follow라서 크롤러는 링크를 계속 따라가므로 글 발견 경로는 유지된다.
#
# 2026-12-01부터 탭 페이지(/tags/ /categories/ /archives/)와 홈 페이지네이션(/pageN/)도 포함.
# 글·홈(/)·about·privacy는 건드리지 않는다.
# 사용자가 보는 태그 탐색 동작에는 아무 변화가 없다.

NOINDEX_META = '<meta name="robots" content="noindex, follow">'

def archive_listing?(page)
  url = page.url.to_s
  # 2026-12-01 확장: 애드센스 "가치 낮은 콘텐츠" 거절 + GSC "크롤링됨-색인 안 됨"
  # 목록에 탭(/tags/ /categories/ /archives/)과 홈 페이지네이션(/page2/…)이
  # 들어 있어서, 글이 아닌 목록 페이지는 전부 색인에서 뺀다(follow 유지).
  return true if url.match?(%r{\A/page\d+/?\z})
  return true if ["/tags/", "/categories/", "/archives/"].include?(url)

  url.start_with?("/tags/", "/categories/")
end

# 생성기(jekyll-archives)가 돈 뒤, 렌더 전에 사이트맵 제외 표시를 붙인다.
# 탭(/archives/ 등)은 site.pages가 아니라 tabs 컬렉션 문서라서 함께 순회한다.
def listing_candidates(site)
  tabs = site.collections["tabs"]&.docs || []
  site.pages + tabs
end

Jekyll::Hooks.register :site, :pre_render do |site|
  listing_candidates(site).each do |page|
    page.data["sitemap"] = false if archive_listing?(page)
  end
end

# 렌더된 HTML의 <head> 바로 뒤에 noindex 메타를 삽입한다.
# 테마가 젬(gem)이라 레이아웃을 오버라이드하지 않고 출력만 손댄다.
#
# 주의: 최종 출력은 압축(minify)되어 **`</head>` 종료 태그가 제거된다.**
# 그래서 종료 태그가 아니라 여는 `<head>` 뒤에 끼워 넣어야 한다.
Jekyll::Hooks.register :site, :post_render do |site|
  listing_candidates(site).each do |page|
    next unless archive_listing?(page)
    next if page.output.nil? || page.output.include?(NOINDEX_META)

    page.output = page.output.sub("<head>", "<head>#{NOINDEX_META}")
  end
end
