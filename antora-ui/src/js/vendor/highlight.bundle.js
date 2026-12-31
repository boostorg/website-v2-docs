;(function () {
  'use strict'

  var hljs = require('highlight.js/lib/common')
  var CppHighlight = require('./cpp-highlight')

  // Only register languages not included in common bundle
  hljs.registerLanguage('cmake', require('highlight.js/lib/languages/cmake'))

  // Highlighters rebuild a block from its text, which drops Asciidoctor's callout markup:
  // <i class="conum" data-value="1"></i><b>(1)</b>, or <b class="conum">(1)</b> without font icons.
  // Take the callouts out first, and return them with their position in the remaining text.
  function detachCallouts (el) {
    var callouts = []
    Array.prototype.slice.call(el.querySelectorAll('.conum')).forEach(function (conum) {
      var nodes = [conum]
      var next = conum.nextSibling
      if (conum.tagName === 'I' && next && next.nodeName === 'B') nodes.push(next)
      var range = document.createRange()
      range.setStart(el, 0)
      range.setEndBefore(conum)
      callouts.push({ offset: range.toString().length, nodes: nodes })
      nodes.forEach(function (node) {
        node.parentNode.removeChild(node)
      })
    })
    return callouts
  }

  // Put callouts back at the same text position. Goes last to first so that a callout
  // already in place never shifts the offset of the ones still to come.
  function restoreCallouts (el, callouts) {
    callouts.slice().reverse().forEach(function (callout) {
      var walker = document.createTreeWalker(el, window.NodeFilter.SHOW_TEXT)
      var remaining = callout.offset
      var text = walker.nextNode()
      while (text && remaining > text.length) {
        remaining -= text.length
        text = walker.nextNode()
      }
      var parent = text ? text.parentNode : el
      var before = text ? text.splitText(remaining) : null
      callout.nodes.forEach(function (node) {
        parent.insertBefore(node, before)
      })
    })
  }

  var detached = new WeakMap()
  hljs.addPlugin({
    'before:highlightElement': function (data) {
      // highlight.js skips blocks it has already highlighted, so there would be no restore
      if (!data.el.dataset.highlighted) detached.set(data.el, detachCallouts(data.el))
    },
    'after:highlightElement': function (data) {
      restoreCallouts(data.el, detached.get(data.el) || [])
      detached.delete(data.el)
    },
  })

  // Replace C++ highlighting AFTER highlight.js processes blocks
  // Let hljs work initially, then replace C++ blocks with custom highlighter
  function processCppBlocks () {
    // Selectors for C++ code blocks that highlight.js has already processed
    var cppSelectors = [
      'code.language-cpp.hljs',
      'code.language-c++.hljs',
      'code[data-lang="cpp"].hljs',
      'code[data-lang="c++"].hljs',
      '.doc pre.highlight code[data-lang="cpp"].hljs',
      '.doc pre.highlight code[data-lang="c++"].hljs',
    ]

    var processedCount = 0

    cppSelectors.forEach(function (selector) {
      try {
        document.querySelectorAll(selector).forEach(function (el) {
          // Skip if already processed
          if (el.classList.contains('cpp-highlight')) return

          // Replace highlight.js's C++ highlighting with our custom highlighter
          // This gives us full control over C++ syntax highlighting
          var callouts = detachCallouts(el)
          CppHighlight.highlightElement(el)
          restoreCallouts(el, callouts)

          // Mark as processed with our custom highlighter
          el.classList.add('cpp-highlight')
          processedCount++
        })
      } catch (e) {
        console.warn('cpp-highlight error:', selector, e)
      }
    })

    if (processedCount > 0) {
      console.log('cpp-highlight: Replaced ' + processedCount + ' C++ code blocks')
    }
  }

  // Process C++ blocks after highlight.js runs
  function initHighlighting () {
    // First, let highlight.js process everything
    hljs.highlightAll()

    // Then, replace C++ blocks with our custom highlighter
    // Use setTimeout to ensure highlight.js is completely done
    setTimeout(function () {
      processCppBlocks()
    }, 0)
  }

  // Process when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHighlighting)
  } else {
    // DOM already loaded
    initHighlighting()
  }

  // Also use MutationObserver to catch dynamically added content
  // Process C++ blocks after highlight.js processes new content
  if (typeof window.MutationObserver !== 'undefined') {
    var observer = new window.MutationObserver(function (mutations) {
      var shouldProcess = false
      mutations.forEach(function (mutation) {
        if (mutation.addedNodes.length > 0) {
          shouldProcess = true
        }
      })
      if (shouldProcess) {
        // Wait a bit for highlight.js to process new content
        setTimeout(function () {
          processCppBlocks()
        }, 100)
      }
    })
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    })
  }

  window.hljs = hljs
})()
