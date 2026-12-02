import { graphlib, layout } from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type { DiagramContent } from '../../api/types';

const W = 180;
const H = 64;

export function toFlow(d: DiagramContent): { nodes: Node[]; edges: Edge[] } {
  const g = new graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'TB', nodesep: 50, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));
  d.nodes.forEach((n) => g.setNode(n.id, { width: W, height: H }));
  d.edges.forEach((e, i) => g.setEdge(e.source, e.target, {}, String(i)));
  layout(g);
  return {
    nodes: d.nodes.map((n) => {
      const p = g.node(n.id);
      return {
        id: n.id, position: { x: p.x - W / 2, y: p.y - H / 2 }, data: { label: n.label },
        className: `node-${n.kind}`, style: { width: W },
      };
    }),
    edges: d.edges.map((e, i) => ({ id: String(i), source: e.source, target: e.target, label: e.label, animated: true })),
  };
}
