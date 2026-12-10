# Architecture

<Two or three sentences: what this system does and what the major pieces are. Link
to the decisions record for *why*; this file is *what*.>

```
<A diagram, in ASCII. Boxes for the parts that exist, arrows for what calls what,
and the protocol or format on each arrow. Keep it small enough to read in one go —
if it does not fit on a screen, the thing it describes probably has two diagrams in
it.>
```

## Layout

<One line per directory or module that holds real decisions. What it owns, and what
it is forbidden from knowing about. Skip anything whose name already says it.>

- `<path>`: <what it owns. What it must not reach for.>

## Contracts

<One subsection per seam. A seam is anywhere two parts agree on a shape: a wire
format, a function signature others depend on, a file on disk, a database table, a
queue message. For each one, the shape, who produces it, who consumes it, and what
happens when it changes.>

### <The thing crossing the seam>

<The shape. A type, a JSON sketch with comments, a table of fields — whatever reads
clearest. Then: what is required, what may be absent, what the ranges are, and which
file is the reference implementation. Say explicitly what a consumer may rely on and
what it may not.>

<If there is a version number, say when it must be bumped.>

## Invariants

<Properties that hold across the whole system. These are the unguessable part. Each
one: the property, why it exists, and the test that enforces it if there is one.>

- **`<property>`.** <Why. What would break without it. Enforced by `<test>`, or: not
  currently tested.>

## Known rough edges

<Optional, and honest. Places where the design is not what it should be, and what
would have to happen to fix them. An agent that knows a seam is provisional treats
it differently from one that believes it is deliberate.>
