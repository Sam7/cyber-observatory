# Third-party material

World country geometries: Natural Earth, 1:110m low resolution, public domain (https://www.naturalearthdata.com/about/terms-of-use/). Simplified indicative Australian state-line segments generated locally. D3 v3 bundled in src/d3.v3.min.js (https://github.com/d3/d3/tree/v3.5.17); BSD 3-Clause license, reproduced below. Public disclosures are linked individually in data/incidents.json; factual summaries do not constitute a license to redistribute any upstream database. Confirm source-specific terms before automated public distribution.

D3 copyright (c) 2010-2016, Michael Bostock. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

The React geography view uses MapLibre GL JS (BSD 3-Clause; see `node_modules/maplibre-gl/LICENSE.txt` after installation) and the Natural Earth geometry described above. MapLibre is a software dependency; its licence does not apply to the pilot incident dataset.

The standalone candidate New Zealand full-extent regional geometry is attributed in [public/geography/ATTRIBUTION.md](public/geography/ATTRIBUTION.md). It is not yet used by the map; see [geographic source assessment](docs/GEOGRAPHY-SOURCES.md) for licence and quality limits.

The review-only VCDB-derived index is attributed separately in [data/review/VCDB-ATTRIBUTION.md](data/review/VCDB-ATTRIBUTION.md) and carries CC BY-SA 4.0. That data licence does not relicense the software or original evidence.
